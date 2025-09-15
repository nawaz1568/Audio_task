import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, AppState } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import RecordingList from '../components/RecordingList';
import Slider from '@react-native-community/slider';

const RECORDINGS_DIR = FileSystem.documentDirectory + 'recordings/';
const METADATA_KEY = 'recordings_metadata';

export default function AudioRecorderScreen() {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [recording, setRecording] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState([]);
  const [playbackStatus, setPlaybackStatus] = useState(null);
  const [currentPlayingUri, setCurrentPlayingUri] = useState(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const playbackSoundRef = useRef(null);
  const recordingStartTime = useRef(null);
  const pausedDuration = useRef(0); // Track total paused time
  const pauseStartTime = useRef(null); // Track when pause started
  const durationInterval = useRef(null);

  useEffect(() => {
    initializeApp();

    // Handle app state changes for background recording
    const handleAppStateChange = (nextAppState) => {
      if (nextAppState === 'background' && recording && !isPaused) {
        console.log('App backgrounded - recording continues');
      } else if (nextAppState === 'active' && recording) {
        console.log('App active - recording still running');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription?.remove();
      cleanup();
    };
  }, []);

  async function initializeApp() {
    try {
      // Request permissions
      const { status } = await Audio.requestPermissionsAsync();
      setPermissionGranted(status === 'granted');
      
      // Ensure recordings directory exists
      await ensureRecordingsDir();
      
      // Load saved recordings
      await loadSavedRecordings();
      
      // Set audio mode for recording and playback - SIMPLIFIED VERSION
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
    } catch (error) {
      console.error('Failed to initialize app:', error);
    }
  }

  async function cleanup() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.unloadAsync();
      }
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
      if (recording) {
        await recording.stopAndUnloadAsync();
      }
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }

  async function ensureRecordingsDir() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(RECORDINGS_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
      }
    } catch (error) {
      console.error('Failed to create recordings directory:', error);
    }
  }

  async function saveMetadata(recordings) {
    try {
      await AsyncStorage.setItem(METADATA_KEY, JSON.stringify(recordings));
    } catch (error) {
      console.error('Failed to save metadata:', error);
    }
  }

  async function loadMetadata() {
    try {
      const data = await AsyncStorage.getItem(METADATA_KEY);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.error('Failed to load metadata:', error);
      return {};
    }
  }

  async function loadSavedRecordings() {
    try {
      const files = await FileSystem.readDirectoryAsync(RECORDINGS_DIR);
      const metadata = await loadMetadata();
      
      const items = await Promise.all(files.map(async (name) => {
        const uri = RECORDINGS_DIR + name;
        const info = await FileSystem.getInfoAsync(uri);
        const meta = metadata[name] || {};
        
        return { 
          id: name, 
          name: meta.displayName || name,
          uri, 
          size: info.size,
          duration: meta.duration || 0,
          createdAt: meta.createdAt || info.modificationTime,
          tags: meta.tags || []
        };
      }));
      
      items.sort((a, b) => b.createdAt - a.createdAt);
      setSavedRecordings(items);
    } catch (error) {
      console.error('loadSavedRecordings', error);
      setSavedRecordings([]);
    }
  }

  function startDurationCounter() {
    recordingStartTime.current = Date.now();
    pausedDuration.current = 0; // Reset paused duration
    pauseStartTime.current = null;
    setRecordingDuration(0);
    
    durationInterval.current = setInterval(() => {
      if (recordingStartTime.current && !isPaused) {
        const totalElapsed = Date.now() - recordingStartTime.current;
        const actualRecordingTime = Math.floor((totalElapsed - pausedDuration.current) / 1000);
        setRecordingDuration(actualRecordingTime);
      }
    }, 1000);
  }

  function stopDurationCounter() {
    if (durationInterval.current) {
      clearInterval(durationInterval.current);
      durationInterval.current = null;
    }
  }

  async function startRecording() {
    try {
      if (!permissionGranted) {
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission required', 'Microphone permission is required to record.');
          return;
        }
        setPermissionGranted(true);
      }

      // Stop any current playback
      await stopPlayback();

      const rec = new Audio.Recording();
      
      // Use simple recording options to avoid compatibility issues
      const recordingOptions = {
        android: {
          extension: '.m4a',
          outputFormat: Audio.RECORDING_OPTION_ANDROID_OUTPUT_FORMAT_MPEG_4,
          audioEncoder: Audio.RECORDING_OPTION_ANDROID_AUDIO_ENCODER_AAC,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
        },
        ios: {
          extension: '.m4a',
          outputFormat: Audio.RECORDING_OPTION_IOS_OUTPUT_FORMAT_MPEG4AAC,
          audioQuality: Audio.RECORDING_OPTION_IOS_AUDIO_QUALITY_HIGH,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
      };
      
      await rec.prepareToRecordAsync(recordingOptions);
      
      rec.setOnRecordingStatusUpdate((status) => {
        console.log('Recording status:', status);
      });

      await rec.startAsync();
      setRecording(rec);
      setIsPaused(false);
      startDurationCounter();
    } catch (error) {
      console.error('startRecording', error);
      Alert.alert('Error', 'Could not start recording: ' + error.message);
    }
  }

  async function pauseRecording() {
    try {
      if (!recording) return;
      await recording.pauseAsync();
      setIsPaused(true);
      
      // Record when the pause started
      pauseStartTime.current = Date.now();
      
      stopDurationCounter();
    } catch (error) {
      console.error('pauseRecording', error);
    }
  }

  async function resumeRecording() {
    try {
      if (!recording) return;
      
      // Calculate how long we were paused and add it to total paused duration
      if (pauseStartTime.current) {
        const pauseDuration = Date.now() - pauseStartTime.current;
        pausedDuration.current += pauseDuration;
        pauseStartTime.current = null;
      }
      
      await recording.startAsync();
      setIsPaused(false);
      
      // Restart the interval counter
      durationInterval.current = setInterval(() => {
        if (recordingStartTime.current && !isPaused) {
          const totalElapsed = Date.now() - recordingStartTime.current;
          const actualRecordingTime = Math.floor((totalElapsed - pausedDuration.current) / 1000);
          setRecordingDuration(actualRecordingTime);
        }
      }, 1000);
    } catch (error) {
      console.error('resumeRecording', error);
    }
  }

  async function stopRecording() {
    try {
      if (!recording) return;
      
      stopDurationCounter();
      await recording.stopAndUnloadAsync();
      
      const uri = recording.getURI();
      if (!uri) {
        Alert.alert('Error', 'Recording URI is null');
        return;
      }

      const timestamp = Date.now();
      const newName = `rec_${timestamp}.m4a`;
      const dest = RECORDINGS_DIR + newName;
      
      await FileSystem.copyAsync({ from: uri, to: dest });
      
      // Save metadata to AsyncStorage
      const metadata = await loadMetadata();
      metadata[newName] = {
        displayName: `Recording ${new Date(timestamp).toLocaleTimeString()}`,
        duration: recordingDuration,
        createdAt: timestamp,
        tags: []
      };
      await saveMetadata(metadata);
      
      setRecording(null);
      setIsPaused(false);
      setRecordingDuration(0);
      
      // Reset pause tracking variables
      pausedDuration.current = 0;
      pauseStartTime.current = null;
      recordingStartTime.current = null;
      
      await loadSavedRecordings();
      
      Alert.alert('Recording saved', `Saved as: Recording ${new Date(timestamp).toLocaleTimeString()}`);
    } catch (error) {
      console.error('stopRecording', error);
      Alert.alert('Error saving recording', error.message);
    }
  }

  async function deleteRecording(item) {
    try {
      // Delete the file
      await FileSystem.deleteAsync(item.uri);
      
      // Remove from metadata
      const metadata = await loadMetadata();
      delete metadata[item.id];
      await saveMetadata(metadata);
      
      // Stop playback if this file is currently playing
      if (currentPlayingUri === item.uri) {
        await stopPlayback();
      }
      
      await loadSavedRecordings();
      Alert.alert('Success', 'Recording deleted successfully');
    } catch (error) {
      console.error('deleteRecording', error);
      Alert.alert('Error', 'Could not delete recording: ' + error.message);
    }
  }

  async function playRecording(item) {
    try {
      await stopPlayback();
      
      const { sound } = await Audio.Sound.createAsync(
        { uri: item.uri },
        { shouldPlay: true }
      );
      
      playbackSoundRef.current = sound;
      setCurrentPlayingUri(item.uri);

      sound.setOnPlaybackStatusUpdate((status) => {
        setPlaybackStatus(status);
        if (status.didJustFinish) {
          setCurrentPlayingUri(null);
          setPlaybackStatus(null);
        }
      });
    } catch (error) {
      console.error('playRecording', error);
      Alert.alert('Error', 'Could not play recording: ' + error.message);
    }
  }

  async function pausePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.pauseAsync();
      }
    } catch (error) {
      console.error('pausePlayback', error);
    }
  }

  async function resumePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.playAsync();
      }
    } catch (error) {
      console.error('resumePlayback', error);
    }
  }

  async function stopPlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.unloadAsync();
        playbackSoundRef.current = null;
        setPlaybackStatus(null);
        setCurrentPlayingUri(null);
      }
    } catch (error) {
      console.error('stopPlayback', error);
    }
  }

  async function seekPlayback(positionMillis) {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.setPositionAsync(positionMillis);
      }
    } catch (error) {
      console.error('seekPlayback', error);
    }
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🎤 Audio Recorder</Text>

      {recording && (
        <View style={styles.recordingIndicator}>
          <View style={styles.recordingTextContainer}>
            <Ionicons 
              name={isPaused ? "pause-circle" : "radio-button-on"} 
              size={24} 
              color={isPaused ? "#f0ad4e" : "#d9534f"} 
            />
            <Text style={styles.recordingText}>
              {isPaused ? 'Paused' : 'Recording'} - {formatDuration(recordingDuration)}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={[styles.controlBtn, { backgroundColor: recording ? '#d9534f' : '#4CAF50' }]}
          onPress={recording ? stopRecording : startRecording}
        >
          <Ionicons 
            name={recording ? "stop" : "mic"} 
            size={20} 
            color="#fff" 
            style={{ marginRight: 8 }}
          />
          <Text style={styles.controlText}>{recording ? 'Stop' : 'Record'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlBtn, 
            { 
              backgroundColor: isPaused ? '#f0ad4e' : '#2196F3',
              opacity: recording ? 1 : 0.5 
            }
          ]}
          onPress={isPaused ? resumeRecording : pauseRecording}
          disabled={!recording}
        >
          <Ionicons 
            name={isPaused ? "play" : "pause"} 
            size={20} 
            color="#fff" 
            style={{ marginRight: 8 }}
          />
          <Text style={styles.controlText}>{isPaused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ marginTop: 18, width: '100%' }}>
        <View style={styles.sectionHeader}>
          <Ionicons name="list" size={20} color="#333" />
          <Text style={styles.sectionTitle}>
            Saved Recordings ({savedRecordings.length})
          </Text>
        </View>
        <RecordingList
          data={savedRecordings}
          onPlay={playRecording}
          onDelete={deleteRecording}
          currentPlayingUri={currentPlayingUri}
          playbackStatus={playbackStatus}
        />
      </View>

      {playbackStatus && (
        <View style={styles.playbackBox}>
          <View style={styles.playbackHeader}>
            <Ionicons name="musical-notes" size={20} color="#4CAF50" />
            <Text style={styles.playbackText}>
              Playing - {formatDuration(Math.floor((playbackStatus.positionMillis || 0) / 1000))} / {formatDuration(Math.floor((playbackStatus.durationMillis || 0) / 1000))}
            </Text>
          </View>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={0}
            maximumValue={playbackStatus.durationMillis || 1}
            value={playbackStatus.positionMillis || 0}
            onSlidingComplete={(value) => seekPlayback(value)}
            minimumTrackTintColor="#4CAF50"
            maximumTrackTintColor="#ccc"
            thumbStyle={{ backgroundColor: '#4CAF50' }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <TouchableOpacity onPress={pausePlayback} style={styles.smallBtn}>
              <Ionicons name="pause" size={16} color="#666" />
              <Text style={styles.smallBtnText}>Pause</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={resumePlayback} style={styles.smallBtn}>
              <Ionicons name="play" size={16} color="#666" />
              <Text style={styles.smallBtnText}>Resume</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={stopPlayback} style={styles.smallBtn}>
              <Ionicons name="stop" size={16} color="#666" />
              <Text style={styles.smallBtnText}>Stop</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    padding: 16, 
    backgroundColor: '#f7f7fb' 
  },
  title: { 
    fontSize: 20, 
    fontWeight: '700', 
    textAlign: 'center', 
    marginVertical: 8,
    color: '#333'
  },
  recordingIndicator: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    marginVertical: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107'
  },
  recordingTextContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  recordingText: {
    textAlign: 'center',
    fontWeight: '600',
    color: '#856404',
    marginLeft: 8
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8
  },
  sectionTitle: {
    fontWeight: '600',
    marginLeft: 8,
    color: '#333'
  },
  playbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6
  },
  playbackText: {
    marginLeft: 8,
    color: '#333'
  },
  controlsRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between' 
  },
  controlBtn: { 
    flex: 1, 
    marginHorizontal: 6, 
    padding: 14, 
    borderRadius: 8, 
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4
  },
  controlText: { 
    color: '#fff', 
    fontWeight: '700' 
  },
  playbackBox: { 
    marginTop: 16, 
    padding: 12, 
    borderRadius: 8, 
    backgroundColor: '#fff', 
    elevation: 2 
  },
  smallBtn: { 
    padding: 8, 
    backgroundColor: '#eee', 
    borderRadius: 6,
    minWidth: 80,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center'
  },
  smallBtnText: {
    marginLeft: 4,
    color: '#666',
    fontSize: 12
  }
});