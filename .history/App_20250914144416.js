import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AudioRecorderScreen from './screens/AudioRecorderScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#f7f7fb' }}>
        <StatusBar barStyle="dark-content" />
        <AudioRecorderScreen />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}