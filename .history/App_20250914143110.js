import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-audio';
import { File } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { StatusBar } from 'expo-status-bar';

const AudioRecorderApp = () => {
  const [recording, setRecording] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingUri, setRecordingUri] = useState(null);
  const [permissionsGranted, setPermissionsGranted] = useState(false);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    console.log('Initializing app...');
    try {
      // Request permissions
      const audioPermission = await Audio.requestPermissionsAsync();
      const mediaLibraryPermission = await MediaLibrary.requestPermissionsAsync();
      
      if (audioPermission.status === 'granted' && mediaLibraryPermission.status === 'granted') {
        console.log('Permission granted: true');
        setPermissionsGranted(true);
        
        // Set audio mode for recording
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
          playThroughEarpieceAndroid: false,
          staysActiveInBackground: true,
        });
      } else {
        console.log('Permission granted: false');
        Alert.alert('Permissions Required', 'Audio recording and media library permissions are required for this app to work.');
      }
    } catch (error) {
      console.error('Failed to initialize app:', error);
      Alert.alert('Initialization Error', 'Failed to initialize the app. Please restart and try again.');
    }
  };

  const startRecording = async () => {
    if (!permissionsGranted) {
      Alert.alert('No Permissions', 'Please grant audio recording permissions first.');
      return;
    }

    try {
      console.log('Starting recording...');
      
      // Create new recording
      const newRecording = new Audio.Recording();
      
      const recordingOptions = {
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
      };

      await newRecording.prepareToRecordAsync(recordingOptions);
      await newRecording.startAsync();
      
      setRecording(newRecording);
      setIsRecording(true);
      setIsPaused(false);
      console.log('Recording started');
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Recording Error', 'Failed to start recording. Please try again.');
    }
  };

  const pauseRecording = async () => {
    if (!recording || !isRecording) return;

    try {
      if (isPaused) {
        await recording.startAsync();
        setIsPaused(false);
        console.log('Recording resumed');
      } else {
        await recording.pauseAsync();
        setIsPaused(true);
        console.log('Recording paused');
      }
    } catch (error) {
      console.error('Failed to pause/resume recording:', error);
      Alert.alert('Recording Error', 'Failed to pause/resume recording.');
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    try {
      console.log('Stopping recording...');
      
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      
      if (uri) {
        setRecordingUri(uri);
        await saveRecording(uri);
      }
      
      setRecording(null);
      setIsRecording(false);
      setIsPaused(false);
      console.log('Recording stopped');
    } catch (error) {
      console.error('stopRecording error:', error);
      Alert.alert('Save Error', 'Recording stopped but failed to save properly.');
    }
  };

  const saveRecording = async (uri) => {
    try {
      // Create a new file name with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `recording_${timestamp}.m4a`;
      
      // Use the new File API instead of deprecated copyAsync
      const sourceFile = new File(uri);
      
      // Save to media library
      const asset = await MediaLibrary.createAssetAsync(uri);
      const album = await MediaLibrary.getAlbumAsync('Recordings');
      
      if (album == null) {
        await MediaLibrary.createAlbumAsync('Recordings', asset, false);
      } else {
        await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
      }
      
      Alert.alert('Success', `Recording saved as ${fileName}`);
      console.log('Recording saved successfully');
    } catch (error) {
      console.error('Failed to save recording:', error);
      Alert.alert('Save Error', 'Failed to save the recording to your device.');
    }
  };

  const playRecording = async () => {
    if (!recordingUri) return;

    try {
      const sound = new Audio.Sound();
      await sound.loadAsync({ uri: recordingUri });
      await sound.playAsync();
      
      // Cleanup sound object when playback is finished
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          sound.unloadAsync();
        }
      });
      
      Alert.alert('Playback', 'Playing your recording...');
    } catch (error) {
      console.error('Failed to play recording:', error);
      Alert.alert('Playback Error', 'Failed to play the recording.');
    }
  };

  const getRecordingTime = () => {
    if (!recording || !isRecording) return '00:00';
    
    // This is a simplified time display - you might want to implement
    // a proper timer with useEffect and setInterval for real-time updates
    return '00:00';
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        
        <View style={styles.header}>
          <Text style={styles.title}>Audio Recorder</Text>
          <Text style={styles.subtitle}>
            {!permissionsGranted 
              ? 'Requesting permissions...' 
              : isRecording 
                ? isPaused 
                  ? 'Recording paused' 
                  : 'Recording...' 
                : 'Ready to record'
            }
          </Text>
        </View>

        <View style={styles.timeContainer}>
          <Text style={styles.timeText}>{getRecordingTime()}</Text>
        </View>

        <View style={styles.controlsContainer}>
          {!isRecording ? (
            <TouchableOpacity
              style={[styles.button, styles.recordButton]}
              onPress={startRecording}
              disabled={!permissionsGranted}
            >
              <Text style={styles.buttonText}>Start Recording</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.recordingControls}>
              <TouchableOpacity
                style={[styles.button, styles.pauseButton]}
                onPress={pauseRecording}
              >
                <Text style={styles.buttonText}>
                  {isPaused ? 'Resume' : 'Pause'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.button, styles.stopButton]}
                onPress={stopRecording}
              >
                <Text style={styles.buttonText}>Stop</Text>
              </TouchableOpacity>
            </View>
          )}

          {recordingUri && !isRecording && (
            <TouchableOpacity
              style={[styles.button, styles.playButton]}
              onPress={playRecording}
            >
              <Text style={styles.buttonText}>Play Last Recording</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.infoContainer}>
          <Text style={styles.infoText}>
            Recordings are saved to your device's media library
          </Text>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 20,
  },
  header: {
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  timeContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  timeText: {
    fontSize: 48,
    fontWeight: '300',
    color: '#333',
    fontFamily: Platform.OS === 'ios' ? 'Helvetica Neue' : 'monospace',
  },
  controlsContainer: {
    alignItems: 'center',
    gap: 20,
  },
  recordingControls: {
    flexDirection: 'row',
    gap: 20,
  },
  button: {
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 25,
    minWidth: 120,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  recordButton: {
    backgroundColor: '#FF6B6B',
  },
  pauseButton: {
    backgroundColor: '#4ECDC4',
  },
  stopButton: {
    backgroundColor: '#45B7D1',
  },
  playButton: {
    backgroundColor: '#96CEB4',
    marginTop: 20,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  infoContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
});

export default AudioRecorderApp;