import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, AppState } from 'react-native';
import { Audio } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
  const durationInterval = useRef(null);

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
        interruptionModeIOS: Audio.InterruptionModeIOS.DoNotMix,
        shouldDuckAndroid: true,
        interruptionModeAndroid: Audio.InterruptionModeAndroid.DuckOthers,
        playThroughEarpieceAndroid: false,
      });
    })();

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
      if (playbackSoundRef.current) {
        playbackSoundRef.current.unloadAsync && playbackSoundRef.current.unloadAsync();
      }
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, [recording, isPaused]);

  async function ensureRecordingsDir() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(RECORDINGS_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
      }
    } catch (error) {
      console.error('Error creating recordings directory:', error);
    }
  }

  async function saveMetadata(recordings) {
    try {
      await AsyncStorage.setItem(METADATA_KEY, JSON.stringify(recordings));
    } catch (e) {
      console.error('Failed to save metadata:', e);
    }
  }

  async function loadMetadata() {
    try {
      const data = await AsyncStorage.getItem(METADATA_KEY);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      console.error('Failed to load metadata:', e);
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
          size: info.size || 0,
          duration: meta.duration || 0,
          createdAt: meta.createdAt || (info.modificationTime || Date.now()),
          tags: meta.tags || []
        };
      }));
      
      items.sort((a, b) => b.createdAt - a.createdAt);
      setSavedRecordings(items);
    } catch (e) {
      console.error('loadSavedRecordings', e);
      setSavedRecordings([]);
    }
  }

  function startDurationCounter() {
    recordingStartTime.current = Date.now();
    setRecordingDuration(0);
    
    durationInterval.current = setInterval(() => {
      if (recordingStartTime.current && !isPaused) {
        const elapsed = Math.floor((Date.now() - recordingStartTime.current) / 1000);
        setRecordingDuration(elapsed);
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
        const p = await Audio.requestPermissionsAsync();
        if (!p.granted) {
          Alert.alert('Permission required', 'Microphone permission is required to record.');
          return;
        }
        setPermissionGranted(true);
      }

      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync({
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
        },
        ios: {
          extension: '.m4a',
          outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
          audioQuality: Audio.IOSAudioQuality.HIGH,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: 'audio/webm;codecs=opus',
          bitsPerSecond: 128000,
        },
      });
      
      rec.setOnRecordingStatusUpdate(status => {
        // Handle recording status if needed
      });

      await rec.startAsync();
      setRecording(rec);
      setIsPaused(false);
      startDurationCounter();
    } catch (e) {
      console.error('startRecording', e);
      Alert.alert('Error', 'Could not start recording: ' + e.message);
    }
  }

  async function pauseRecording() {
    try {
      if (!recording) return;
      
      // Check if recording is actually recording before trying to pause
      const status = await recording.getStatusAsync();
      if (status.canRecord && status.isRecording) {
        await recording.pauseAsync();
        setIsPaused(true);
        stopDurationCounter();
      }
    } catch (e) {
      console.error('pauseRecording', e);
      // If pause fails, we can continue recording - don't show error to user
    }
  }

  async function resumeRecording() {
    try {
      if (!recording) return;
      
      // Check if recording is paused before trying to resume
      const status = await recording.getStatusAsync();
      if (status.canRecord && !status.isRecording) {
        await recording.startAsync();
        setIsPaused(false);
        recordingStartTime.current = Date.now() - (recordingDuration * 1000);
        
        durationInterval.current = setInterval(() => {
          if (recordingStartTime.current && !isPaused) {
            const elapsed = Math.floor((Date.now() - recordingStartTime.current) / 1000);
            setRecordingDuration(elapsed);
          }
        }, 1000);
      }
    } catch (e) {
      console.error('resumeRecording', e);
      // If resume fails, try to continue with current state
      setIsPaused(false);
    }
  }

  async function stopRecording() {
    try {
      if (!recording) return;
      
      stopDurationCounter();
      await recording.stopAndUnloadAsync();
      
      const uri = recording.getURI();
      if (!uri) {
        throw new Error('No recording URI available');
      }
      
      const timestamp = Date.now();
      const newName = `rec_${timestamp}.m4a`;
      const dest = RECORDINGS_DIR + newName;
      
      // Use legacy FileSystem API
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
      await loadSavedRecordings();
      
      Alert.alert('Recording saved', `Saved as: Recording ${new Date(timestamp).toLocaleTimeString()}`);
    } catch (e) {
      console.error('stopRecording', e);
      Alert.alert('Error saving recording', e.message);
      // Reset state even if save failed
      setRecording(null);
      setIsPaused(false);
      setRecordingDuration(0);
    }
  }

  async function deleteRecording(item) {
    try {
      await FileSystem.deleteAsync(item.uri, { idempotent: true });
      
      // Remove from metadata
      const metadata = await loadMetadata();
      delete metadata[item.id];
      await saveMetadata(metadata);
      
      if (currentPlayingUri === item.uri) {
        await stopPlayback();
      }
      await loadSavedRecordings();
    } catch (e) {
      console.error('deleteRecording', e);
      Alert.alert('Error', 'Could not delete recording');
    }
  }

  async function playRecording(item) {
    try {
      await stopPlayback();
      const { sound } = await Audio.Sound.createAsync({ uri: item.uri }, { shouldPlay: true });
      playbackSoundRef.current = sound;
      setCurrentPlayingUri(item.uri);

      sound.setOnPlaybackStatusUpdate(status => {
        setPlaybackStatus(status);
        if (status.didJustFinish) {
          setCurrentPlayingUri(null);
        }
      });
    } catch (e) {
      console.error('playRecording', e);
    }
  }

  async function pausePlayback() {
    try {
      if (playbackSoundRef.current) await playbackSoundRef.current.pauseAsync();
    } catch (e) { console.error(e); }
  }

  async function resumePlayback() {
    try {
      if (playbackSoundRef.current) await playbackSoundRef.current.playAsync();
    } catch (e) { console.error(e); }
  }

  async function stopPlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.unloadAsync();
        playbackSoundRef.current = null;
        setPlaybackStatus(null);
        setCurrentPlayingUri(null);
      }
    } catch (e) { console.error(e); }
  }

  async function seekPlayback(positionMillis) {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.setPositionAsync(positionMillis);
      }
    } catch (e) { console.error(e); }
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
          <Text style={styles.recordingText}>
            {isPaused ? '⏸️ Paused' : '🔴 Recording'} - {formatDuration(recordingDuration)}
          </Text>
        </View>
      )}

      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={[styles.controlBtn, { backgroundColor: recording ? '#d9534f' : '#4CAF50' }]}
          onPress={recording ? stopRecording : startRecording}
        >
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
          <Text style={styles.controlText}>{isPaused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ marginTop: 18, width: '100%' }}>
        <Text style={{ fontWeight: '600', marginBottom: 8 }}>
          Saved Recordings ({savedRecordings.length})
        </Text>
        <RecordingList
          data={savedRecordings}
          onPlay={playRecording}
          onDelete={deleteRecording}
          currentPlayingUri={currentPlayingUri}
        />
      </View>

      {playbackStatus && (
        <View style={styles.playbackBox}>
          <Text style={{ marginBottom: 6 }}>
            {currentPlayingUri ? 'Playing' : ''} - {formatDuration(Math.floor((playbackStatus.positionMillis || 0) / 1000))} / {formatDuration(Math.floor((playbackStatus.durationMillis || 0) / 1000))}
          </Text>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={0}
            maximumValue={playbackStatus.durationMillis || 1}
            value={playbackStatus.positionMillis || 0}
            onSlidingComplete={value => seekPlayback(value)}
            minimumTrackTintColor="#4CAF50"
            maximumTrackTintColor="#ccc"
            thumbStyle={{ backgroundColor: '#4CAF50' }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <TouchableOpacity onPress={pausePlayback} style={styles.smallBtn}>
              <Text>⏸️ Pause</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={resumePlayback} style={styles.smallBtn}>
              <Text>▶️ Resume</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={stopPlayback} style={styles.smallBtn}>
              <Text>⏹️ Stop</Text>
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
    marginVertical: 8 
  },
  recordingIndicator: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    marginVertical: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107'
  },
  recordingText: {
    textAlign: 'center',
    fontWeight: '600',
    color: '#856404'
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
    padding: 10, 
    borderRadius: 8, 
    backgroundColor: '#fff', 
    elevation: 2 
  },
  smallBtn: { 
    padding: 8, 
    backgroundColor: '#eee', 
    borderRadius: 6,
    minWidth: 80,
    alignItems: 'center'
  }
});