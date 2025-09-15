import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Alert } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import RecordingList from '../components/RecordingList';
import Slider from '@react-native-community/slider';

const RECORDINGS_DIR = FileSystem.documentDirectory + 'recordings/';

export default function AudioRecorderScreen() {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [recording, setRecording] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState([]);
  const [playbackStatus, setPlaybackStatus] = useState(null);
  const [currentPlayingUri, setCurrentPlayingUri] = useState(null);
  const playbackSoundRef = useRef(null);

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
      });
    })();

    return () => {
      if (playbackSoundRef.current) {
        playbackSoundRef.current.unloadAsync && playbackSoundRef.current.unloadAsync();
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
      const files = await FileSystem.readDirectoryAsync(RECORDINGS_DIR);
      const items = await Promise.all(files.map(async (name) => {
        const uri = RECORDINGS_DIR + name;
        const info = await FileSystem.getInfoAsync(uri);
        return { id: name, name, uri, size: info.size };
      }));
      items.sort((a,b) => b.id.localeCompare(a.id));
      setSavedRecordings(items);
    } catch (e) {
      console.error('loadSavedRecordings', e);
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
      await rec.prepareToRecordAsync(Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY);
      rec.setOnRecordingStatusUpdate(status => {});

      await rec.startAsync();
      setRecording(rec);
      setIsPaused(false);
    } catch (e) {
      console.error('startRecording', e);
      Alert.alert('Error', 'Could not start recording: ' + e.message);
    }
  }

  async function pauseRecording() {
    try {
      if (!recording) return;
      await recording.pauseAsync();
      setIsPaused(true);
    } catch (e) {
      console.error('pauseRecording', e);
    }
  }

  async function resumeRecording() {
    try {
      if (!recording) return;
      await recording.startAsync();
      setIsPaused(false);
    } catch (e) {
      console.error('resumeRecording', e);
    }
  }

  async function stopRecording() {
    try {
      if (!recording) return;
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      const newName = `rec_${Date.now()}.m4a`;
      const dest = RECORDINGS_DIR + newName;
      await FileSystem.copyAsync({ from: uri, to: dest });
      setRecording(null);
      setIsPaused(false);
      await loadSavedRecordings();
      Alert.alert('Recording saved', newName);
    } catch (e) {
      console.error('stopRecording', e);
      Alert.alert('Error saving recording', e.message);
    }
  }

  async function deleteRecording(item) {
    try {
      await FileSystem.deleteAsync(item.uri, { idempotent: true });
      if (currentPlayingUri === item.uri) {
        await stopPlayback();
      }
      await loadSavedRecordings();
    } catch (e) {
      console.error('deleteRecording', e);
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

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🎤 Audio Recorder</Text>

      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={[styles.controlBtn, { backgroundColor: recording ? '#d9534f' : '#4CAF50' }]}
          onPress={recording ? stopRecording : startRecording}
        >
          <Text style={styles.controlText}>{recording ? 'Stop' : 'Record'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlBtn, { backgroundColor: isPaused ? '#f0ad4e' : '#2196F3' }]}
          onPress={isPaused ? resumeRecording : pauseRecording}
          disabled={!recording}
        >
          <Text style={styles.controlText}>{isPaused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ marginTop: 18, width: '100%' }}>
        <Text style={{ fontWeight: '600', marginBottom: 8 }}>Saved Recordings</Text>
        <RecordingList
          data={savedRecordings}
          onPlay={playRecording}
          onDelete={deleteRecording}
          currentPlayingUri={currentPlayingUri}
        />
      </View>

      {playbackStatus && (
        <View style={styles.playbackBox}>
          <Text style={{ marginBottom: 6 }}>{currentPlayingUri ? 'Playing' : ''}</Text>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={0}
            maximumValue={playbackStatus.durationMillis || 1}
            value={playbackStatus.positionMillis || 0}
            onSlidingComplete={value => seekPlayback(value)}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <TouchableOpacity onPress={pausePlayback} style={styles.smallBtn}><Text>Pause</Text></TouchableOpacity>
            <TouchableOpacity onPress={resumePlayback} style={styles.smallBtn}><Text>Resume</Text></TouchableOpacity>
            <TouchableOpacity onPress={stopPlayback} style={styles.smallBtn}><Text>Stop</Text></TouchableOpacity>
          </View>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16, backgroundColor:'#f7f7fb' },
  title: { fontSize:20, fontWeight:'700', textAlign:'center', marginVertical:8 },
  controlsRow: { flexDirection:'row', justifyContent:'space-between' },
  controlBtn: { flex:1, marginHorizontal:6, padding:14, borderRadius:8, alignItems:'center' },
  controlText: { color:'#fff', fontWeight:'700' },
  playbackBox: { marginTop:16, padding:10, borderRadius:8, backgroundColor:'#fff', elevation:2 },
  smallBtn: { padding:8, backgroundColor:'#eee', borderRadius:6 }
});
