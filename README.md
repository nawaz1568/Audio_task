# Audio Recorder App (Full) - Expo SDK 54

This is a ready-to-run Expo project implementing a full-featured audio recorder for the assignment requirements.

Features:
- Start / Pause / Resume / Stop recording
- Playback with play/pause/stop and seek (slider)
- Save recordings to local FileSystem
- List saved recordings and delete them
- Handles permissions and basic interruption handling

Important: this project intentionally leaves native `expo-*` packages out of `package.json` so you can install correct versions for your environment.
After extracting the ZIP, run:

```powershell
cd AudioRecorderApp_Full
# install core packages matched to your SDK
npx expo install expo-av expo-file-system @react-native-community/slider
# then install other npm deps
npm install
# start
npx expo start
```

Test with Expo Go (v54) on your device.
