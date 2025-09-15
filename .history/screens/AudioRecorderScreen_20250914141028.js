import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, AppState } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RecordingList from '../components/RecordingList';
import Slider from '@react-native-community/slider';
import { StatusBar } from 'expo-status-bar';

const RECORDINGS_DIR = FileSystem.documentDirectory + 'recordings/';
const RECORDINGS_METADATA_KEY = 'saved_recordings_metadata';

export default function AudioRecorderScreen() {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [recording, setRecording] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState([]);
  const [playbackStatus, setPlaybackStatus] = useState(null);
  const [currentPlayingUri, setCurrentPlayingUri] = useState(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const playbackSoundRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    (async () => {
      const p = await Audio.requestPermissionsAsync();
      setPermissionGranted(p.granted);
      await ensureRecordingsDir();
      await loadSavedRecordings();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: Audio.INTERRUPTION_MODE_IOS_DO_NOT_MIX,
        shouldDuckAndroid: true,
        interruptionModeAndroid: Audio.INTERRUPTION_MODE_ANDROID_DUCK_OTHERS,
        playThroughEarpieceAndroid: false,
      });
    })();

    // Handle app state changes for background recording
    const handleAppStateChange = (nextAppState) => {
      if (appStateRef.current.match(/inactive|background/) && nextAppState === 'active') {
        // App has come to the foreground
        console.log('App has come to the foreground!');
      } else if (appStateRef.current === 'active' && nextAppState.match(/inactive|background/)) {
        // App has gone to the background
        console.log('App has gone to the background!');
        // Recording continues in background - no action needed
      }
      appStateRef.current = nextAppState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    // Handle audio interruptions (phone calls, etc.)
    const handleAudioInterruption = (status) => {
      if (status.isRecording === false && isRecording && recording) {
        // Recording was interrupted, pause it
        setIsPaused(true);
        Alert.alert(
          'Recording Paused',
          'Recording was paused due to interruption. Tap Resume to continue.',
          [{ text: 'OK' }]
        );
      }
    };

    return () => {
      subscription?.remove();
      if (playbackSoundRef.current) {
        playbackSoundRef.current.unloadAsync();
      }
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    };
  }, []);

  async function ensureRecordingsDir() {
    const dirInfo = await FileSystem.getInfoAsync(RECORDINGS_DIR);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
    }
  }

  async function loadSavedRecordings() {
    try {
      // Load metadata from AsyncStorage
      const metadataJson = await AsyncStorage.getItem(RECORDINGS_METADATA_KEY);
      let metadata = metadataJson ? JSON.parse(metadataJson) : [];

      // Load actual files from file system
      const files = await FileSystem.readDirectoryAsync(RECORDINGS_DIR);
      
      // Combine metadata with file info
      const items = await Promise.all(files.map(async (fileName) => {
        const uri = RECORDINGS_DIR + fileName;
        const info = await FileSystem.getInfoAsync(uri);
        const meta = metadata.find(m => m.fileName === fileName) || {};
        
        return {
          id: fileName,
          name: meta.displayName || fileName,
          fileName,
          uri,
          size: info.size,
          dateCreated: meta.dateCreated || new Date(info.modificationTime).toISOString(),
          duration: meta.duration || 0
        };
      }));

      // Sort by creation date (newest first)
      items.sort((a, b) => new Date(b.dateCreated) - new Date(a.dateCreated));
      setSavedRecordings(items);
    } catch (e) {
      console.error('loadSavedRecordings', e);
    }
  }

  async function saveRecordingMetadata(fileName, displayName, duration) {
    try {
      const metadataJson = await AsyncStorage.getItem(RECORDINGS_METADATA_KEY);
      const metadata = metadataJson ? JSON.parse(metadataJson) : [];
      
      metadata.push({
        fileName,
        displayName,
        dateCreated: new Date().toISOString(),
        duration
      });

      await AsyncStorage.setItem(RECORDINGS_METADATA_KEY, JSON.stringify(metadata));
    } catch (e) {
      console.error('saveRecordingMetadata', e);
    }
  }

  async function startRecording() {
    try {
      if (!permissionGranted) {
        const p = await Audio.requestPermissionsAsync();
        if (!p.granted) {
          Alert.alert('Permission Required', 'Microphone permission is required to record audio.');
          return;
        }
        setPermissionGranted(true);
      }

      await stopPlayback(); // Stop any playing audio

      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync({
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
      });

      rec.setOnRecordingStatusUpdate((status) => {
        if (status.isRecording) {
          setRecordingDuration(Math.floor(status.durationMillis / 1000));
        }
      });

      await rec.startAsync();
      setRecording(rec);
      setIsRecording(true);
      setIsPaused(false);
      setRecordingDuration(0);

    } catch (e) {
      console.error('startRecording', e);
      Alert.alert('Recording Error', 'Could not start recording: ' + e.message);
    }
  }

  async function pauseRecording() {
    try {
      if (!recording) return;
      await recording.pauseAsync();
      setIsPaused(true);
    } catch (e) {
      console.error('pauseRecording', e);
      Alert.alert('Error', 'Could not pause recording');
    }
  }

  async function resumeRecording() {
    try {
      if (!recording) return;
      await recording.startAsync();
      setIsPaused(false);
    } catch (e) {
      console.error('resumeRecording', e);
      Alert.alert('Error', 'Could not resume recording');
    }
  }

  async function stopRecording() {
    try {
      if (!recording) return;

      const status = await recording.getStatusAsync();
      await recording.stopAndUnloadAsync();
      
      const uri = recording.getURI();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const newName = `recording_${timestamp}.m4a`;
      const dest = RECORDINGS_DIR + newName;
      
      await FileSystem.copyAsync({ from: uri, to: dest });
      
      // Save metadata
      const displayName = `Recording ${new Date().toLocaleString()}`;
      await saveRecordingMetadata(newName, displayName, status.durationMillis);
      
      setRecording(null);
      setIsRecording(false);
      setIsPaused(false);
      setRecordingDuration(0);
      
      await loadSavedRecordings();
      Alert.alert('Success', 'Recording saved successfully!');
      
    } catch (e) {
      console.error('stopRecording', e);
      Alert.alert('Error', 'Could not save recording: ' + e.message);
    }
  }

  async function deleteRecording(item) {
    Alert.alert(
      'Delete Recording',
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await FileSystem.deleteAsync(item.uri, { idempotent: true });
              
              if (currentPlayingUri === item.uri) {
                await stopPlayback();
              }

              // Remove from AsyncStorage metadata
              const metadataJson = await AsyncStorage.getItem(RECORDINGS_METADATA_KEY);
              if (metadataJson) {
                const metadata = JSON.parse(metadataJson);
                const updatedMetadata = metadata.filter(m => m.fileName !== item.fileName);
                await AsyncStorage.setItem(RECORDINGS_METADATA_KEY, JSON.stringify(updatedMetadata));
              }

              await loadSavedRecordings();
            } catch (e) {
              console.error('deleteRecording', e);
              Alert.alert('Error', 'Could not delete recording');
            }
          }
        }
      ]
    );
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
      
    } catch (e) {
      console.error('playRecording', e);
      Alert.alert('Playback Error', 'Could not play recording');
    }
  }

  async function pausePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.pauseAsync();
      }
    } catch (e) {
      console.error('pausePlayback', e);
    }
  }

  async function resumePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.playAsync();
      }
    } catch (e) {
      console.error('resumePlayback', e);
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
    } catch (e) {
      console.error('stopPlayback', e);
    }
  }

  async function seekPlayback(positionMillis) {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.setPositionAsync(positionMillis);
      }
    } catch (e) {
      console.error('seekPlayback', e);
    }
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      
      <Text style={styles.title}>🎤 Audio Recorder</Text>
      
      {isRecording && (
        <View style={styles.recordingIndicator}>
          <Text style={styles.recordingText}>
            {isPaused ? '⏸️ PAUSED' : '🔴 RECORDING'} - {formatTime(recordingDuration)}
          </Text>
        </View>
      )}

      <View style={styles.controlsContainer}>
        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={[
              styles.controlBtn,
              { backgroundColor: isRecording ? '#d9534f' : '#4CAF50' }
            ]}
            onPress={isRecording ? stopRecording : startRecording}
            disabled={!permissionGranted}
          >
            <Text style={styles.controlText}>
              {isRecording ? '⏹️ Stop' : '🎤 Record'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.controlBtn,
              { 
                backgroundColor: isPaused ? '#f0ad4e' : '#2196F3',
                opacity: !isRecording ? 0.5 : 1
              }
            ]}
            onPress={isPaused ? resumeRecording : pauseRecording}
            disabled={!isRecording}
          >
            <Text style={styles.controlText}>
              {isPaused ? '▶️ Resume' : '⏸️ Pause'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.recordingsSection}>
        <Text style={styles.sectionTitle}>
          📁 Saved Recordings ({savedRecordings.length})
        </Text>
        <RecordingList
          data={savedRecordings}
          onPlay={playRecording}
          onDelete={deleteRecording}
          currentPlayingUri={currentPlayingUri}
        />
      </View>

      {playbackStatus && (
        <View style={styles.playbackControls}>
          <Text style={styles.playbackTitle}>🎵 Now Playing</Text>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={playbackStatus.durationMillis || 1}
            value={playbackStatus.positionMillis || 0}
            onSlidingComplete={seekPlayback}
            minimumTrackTintColor="#4CAF50"
            maximumTrackTintColor="#ddd"
            thumbStyle={{ backgroundColor: '#4CAF50' }}
          />
          <View style={styles.timeContainer}>
            <Text style={styles.timeText}>
              {formatTime(Math.floor((playbackStatus.positionMillis || 0) / 1000))}
            </Text>
            <Text style={styles.timeText}>
              {formatTime(Math.floor((playbackStatus.durationMillis || 0) / 1000))}
            </Text>
          </View>
          <View style={styles.playbackButtonsRow}>
            <TouchableOpacity 
              onPress={pausePlayback} 
              style={styles.playbackBtn}
              disabled={!playbackStatus.isLoaded || !playbackStatus.isPlaying}
            >
              <Text style={styles.playbackBtnText}>⏸️ Pause</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={resumePlayback} 
              style={styles.playbackBtn}
              disabled={!playbackStatus.isLoaded || playbackStatus.isPlaying}
            >
              <Text style={styles.playbackBtnText}>▶️ Play</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={stopPlayback} 
              style={[styles.playbackBtn, { backgroundColor: '#d9534f' }]}
            >
              <Text style={styles.playbackBtnText}>⏹️ Stop</Text>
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
    backgroundColor: '#f8f9fa',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 20,
    color: '#333',
  },
  recordingIndicator: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107',
  },
  recordingText: {
    textAlign: 'center',
    fontWeight: 'bold',
    color: '#856404',
    fontSize: 16,
  },
  controlsContainer: {
    marginBottom: 20,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  controlBtn: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  controlText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  recordingsSection: {
    flex: 1,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#333',
  },
  playbackControls: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  playbackTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 12,
    color: '#333',
  },
  slider: {
    width: '100%',
    height: 40,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  timeText: {
    fontSize: 12,
    color: '#666',
  },
  playbackButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 8,
  },
  playbackBtn: {
    flex: 1,
    padding: 12,
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    alignItems: 'center',
  },
  playbackBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});