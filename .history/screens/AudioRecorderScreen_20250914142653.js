import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, AppState, FlatList } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Slider from '@react-native-community/slider';

const RECORDINGS_DIR = FileSystem.documentDirectory + 'recordings/';
const METADATA_KEY = 'recordings_metadata';

// RecordingList Component (inline to avoid import issues)
function RecordingList({ 
  data = [], 
  onPlay = () => {}, 
  onDelete = () => {}, 
  currentPlayingUri = null 
}) {
  
  function formatDuration(seconds) {
    if (!seconds || seconds === 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function handleDelete(item) {
    Alert.alert(
      'Delete Recording',
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => onDelete(item)
        }
      ]
    );
  }

  function renderEmpty() {
    return (
      <View style={listStyles.emptyContainer}>
        <Text style={listStyles.emptyText}>🎤</Text>
        <Text style={listStyles.emptySubtext}>No recordings yet</Text>
        <Text style={listStyles.emptyHint}>Tap "Record" to start your first recording</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={renderEmpty}
      style={{ maxHeight: 300 }}
      renderItem={({ item, index }) => (
        <View style={[
          listStyles.row,
          currentPlayingUri === item.uri && listStyles.playingRow
        ]}>
          <View style={listStyles.indexContainer}>
            <Text style={listStyles.indexText}>{index + 1}</Text>
          </View>
          
          <View style={listStyles.contentContainer}>
            <Text numberOfLines={1} style={listStyles.name}>
              {item.name}
            </Text>
            <View style={listStyles.metaRow}>
              <Text style={listStyles.meta}>
                {formatFileSize(item.size)}
              </Text>
              {item.duration > 0 && (
                <>
                  <Text style={listStyles.metaSeparator}>•</Text>
                  <Text style={listStyles.meta}>
                    {formatDuration(item.duration)}
                  </Text>
                </>
              )}
              <Text style={listStyles.metaSeparator}>•</Text>
              <Text style={listStyles.meta}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
          
          <View style={listStyles.buttonsContainer}>
            <TouchableOpacity 
              style={[
                listStyles.btn, 
                listStyles.playBtn,
                currentPlayingUri === item.uri && listStyles.playingBtn
              ]} 
              onPress={() => onPlay(item)}
            >
              <Text style={listStyles.btnText}>
                {currentPlayingUri === item.uri ? '⏸️' : '▶️'}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[listStyles.btn, listStyles.deleteBtn]} 
              onPress={() => handleDelete(item)}
            >
              <Text style={listStyles.btnText}>🗑️</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    />
  );
}

export default function AudioRecorderScreen() {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [recording, setRecording] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState([]);
  const [playbackStatus, setPlaybackStatus] = useState(null);
  const [currentPlayingUri, setCurrentPlayingUri] = useState(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const playbackSoundRef = useRef(null);
  const recordingStartTime = useRef(null);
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
      if (playbackSoundRef.current) {
        playbackSoundRef.current.unloadAsync();
      }
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, []);

  async function initializeApp() {
    try {
      console.log('Initializing app...');
      
      // Request permissions
      const p = await Audio.requestPermissionsAsync();
      setPermissionGranted(p.granted);
      console.log('Permission granted:', p.granted);
      
      // Setup audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: Audio.InterruptionModeIOS.DoNotMix,
        shouldDuckAndroid: true,
        interruptionModeAndroid: Audio.InterruptionModeAndroid.DuckOthers,
        playThroughEarpieceAndroid: false,
      });
      
      // Create recordings directory
      await ensureRecordingsDir();
      
      // Load saved recordings
      await loadSavedRecordings();
      
      setIsLoading(false);
      console.log('App initialized successfully');
    } catch (error) {
      console.error('Failed to initialize app:', error);
      setIsLoading(false);
      Alert.alert('Initialization Error', 'Failed to initialize the app: ' + error.message);
    }
  }

  async function ensureRecordingsDir() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(RECORDINGS_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
        console.log('Created recordings directory');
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
      console.log('Loading saved recordings...');
      const files = await FileSystem.readDirectoryAsync(RECORDINGS_DIR);
      const metadata = await loadMetadata();
      console.log('Found files:', files.length);
      
      const items = await Promise.all(files.map(async (name) => {
        try {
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
        } catch (error) {
          console.error('Error processing file', name, error);
          return null;
        }
      }));
      
      // Filter out null items and sort
      const validItems = items.filter(item => item !== null);
      validItems.sort((a, b) => b.createdAt - a.createdAt);
      setSavedRecordings(validItems);
      console.log('Loaded recordings:', validItems.length);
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
      console.log('Starting recording...');
      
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

      await rec.startAsync();
      setRecording(rec);
      setIsPaused(false);
      startDurationCounter();
      console.log('Recording started');
    } catch (e) {
      console.error('startRecording', e);
      Alert.alert('Error', 'Could not start recording: ' + e.message);
    }
  }

  async function pauseRecording() {
    try {
      if (!recording) return;
      
      const status = await recording.getStatusAsync();
      if (status.canRecord && status.isRecording) {
        await recording.pauseAsync();
        setIsPaused(true);
        stopDurationCounter();
        console.log('Recording paused');
      }
    } catch (e) {
      console.error('pauseRecording', e);
    }
  }

  async function resumeRecording() {
    try {
      if (!recording) return;
      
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
        console.log('Recording resumed');
      }
    } catch (e) {
      console.error('resumeRecording', e);
      setIsPaused(false);
    }
  }

  async function stopRecording() {
    try {
      if (!recording) return;
      
      console.log('Stopping recording...');
      stopDurationCounter();
      await recording.stopAndUnloadAsync();
      
      const uri = recording.getURI();
      if (!uri) {
        throw new Error('No recording URI available');
      }
      
      const timestamp = Date.now();
      const newName = `rec_${timestamp}.m4a`;
      const dest = RECORDINGS_DIR + newName;
      
      // Copy file using legacy method
      await FileSystem.copyAsync({ from: uri, to: dest });
      
      // Save metadata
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
      console.log('Recording saved successfully');
    } catch (e) {
      console.error('stopRecording', e);
      Alert.alert('Error saving recording', e.message);
      setRecording(null);
      setIsPaused(false);
      setRecordingDuration(0);
    }
  }

  async function deleteRecording(item) {
    try {
      await FileSystem.deleteAsync(item.uri, { idempotent: true });
      
      const metadata = await loadMetadata();
      delete metadata[item.id];
      await saveMetadata(metadata);
      
      if (currentPlayingUri === item.uri) {
        await stopPlayback();
      }
      await loadSavedRecordings();
      console.log('Recording deleted');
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
      console.log('Playing recording');
    } catch (e) {
      console.error('playRecording', e);
      Alert.alert('Error', 'Could not play recording');
    }
  }

  async function pausePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.pauseAsync();
      }
    } catch (e) { 
      console.error(e); 
    }
  }

  async function resumePlayback() {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.playAsync();
      }
    } catch (e) { 
      console.error(e); 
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
      console.error(e); 
    }
  }

  async function seekPlayback(positionMillis) {
    try {
      if (playbackSoundRef.current) {
        await playbackSoundRef.current.setPositionAsync(positionMillis);
      }
    } catch (e) { 
      console.error(e); 
    }
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  if (isLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.title}>🎤 Audio Recorder</Text>
        <Text style={{ marginTop: 20, color: '#666' }}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🎤 Audio Recorder</Text>

      {!permissionGranted && (
        <View style={styles.permissionWarning}>
          <Text style={styles.permissionText}>
            ⚠️ Microphone permission required
          </Text>
        </View>
      )}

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

      <View style={styles.recordingsSection}>
        <Text style={styles.sectionTitle}>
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
          <Text style={styles.playbackTitle}>
            Playing - {formatDuration(Math.floor((playbackStatus.positionMillis || 0) / 1000))} / {formatDuration(Math.floor((playbackStatus.durationMillis || 0) / 1000))}
          </Text>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={playbackStatus.durationMillis || 1}
            value={playbackStatus.positionMillis || 0}
            onSlidingComplete={seekPlayback}
            minimumTrackTintColor="#4CAF50"
            maximumTrackTintColor="#ccc"
            thumbStyle={{ backgroundColor: '#4CAF50' }}
          />
          <View style={styles.playbackControls}>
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
  centered: {
    justifyContent: 'center',
    alignItems: 'center'
  },
  title: { 
    fontSize: 20, 
    fontWeight: '700', 
    textAlign: 'center', 
    marginVertical: 8 
  },
  permissionWarning: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    marginVertical: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107'
  },
  permissionText: {
    textAlign: 'center',
    fontWeight: '600',
    color: '#856404'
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
    justifyContent: 'space-between',
    marginVertical: 10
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
  recordingsSection: {
    marginTop: 18, 
    flex: 1
  },
  sectionTitle: {
    fontWeight: '600', 
    marginBottom: 8,
    fontSize: 16
  },
  playbackBox: { 
    marginTop: 16, 
    padding: 10, 
    borderRadius: 8, 
    backgroundColor: '#fff', 
    elevation: 2 
  },
  playbackTitle: {
    marginBottom: 6,
    textAlign: 'center',
    fontWeight: '500'
  },
  slider: {
    width: '100%', 
    height: 40
  },
  playbackControls: {
    flexDirection: 'row', 
    justifyContent: 'space-between'
  },
  smallBtn: { 
    padding: 8, 
    backgroundColor: '#eee', 
    borderRadius: 6,
    minWidth: 80,
    alignItems: 'center'
  }
});

const listStyles = StyleSheet.create({
  row: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingVertical: 12, 
    paddingHorizontal: 12, 
    backgroundColor: '#fff', 
    borderRadius: 8, 
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  playingRow: {
    backgroundColor: '#e8f5e8',
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50'
  },
  indexContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  indexText: {
    fontWeight: '600',
    color: '#666',
    fontSize: 12
  },
  contentContainer: {
    flex: 1,
    marginRight: 8
  },
  name: { 
    fontWeight: '600',
    fontSize: 16,
    color: '#333',
    marginBottom: 4
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  meta: { 
    color: '#666', 
    fontSize: 12
  },
  metaSeparator: {
    color: '#ccc',
    marginHorizontal: 6,
    fontSize: 12
  },
  buttonsContainer: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  btn: { 
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8
  },
  playBtn: {
    backgroundColor: '#4CAF50'
  },
  playingBtn: {
    backgroundColor: '#ff9800'
  },
  deleteBtn: {
    backgroundColor: '#f44336'
  },
  btnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600'
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20
  },
  emptyText: {
    fontSize: 48,
    marginBottom: 16
  },
  emptySubtext: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8
  },
  emptyHint: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center'
  }
});