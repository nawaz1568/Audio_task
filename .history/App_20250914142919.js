import React from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AudioRecorderScreen from './screens/AudioRecorderScreen';

export default function App() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f7f7fb' }}>
      <StatusBar barStyle="dark-content" />
      <AudioRecorderScreen />
    </SafeAreaView>
  );
}
