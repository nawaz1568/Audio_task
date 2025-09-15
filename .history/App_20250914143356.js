import React from 'react';
import { SafeAreaView, StatusBar } from 'react-native';
import AudioRecorderScreen from './screens/AudioRecorderScreen';

export default function App() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f7f7fb' }}>
      <StatusBar barStyle="dark-content" />
      <AudioRecorderScreen />
    </SafeAreaView>
  );
}
