# Rallyread

Mobile form reader for badminton, tennis, pickleball, padel, running, and cycling. One TypeScript app, built with Expo, for Android and iOS.

The phone camera reads the body on the device. A session scores form, names a playing style, breaks the session into a match read, and lists tendencies. Posting saves that read on the phone. The video is not uploaded.

Live pose uses MediaPipe through `@yosefsabag/mediapipe-pose`. That native module does not load in Expo Go. Run a development build:

```sh
npm install
npx expo run:android
npx expo run:ios
```

`run:ios` needs Xcode on a Mac. `run:android` needs the Android SDK.

The sample athlete on the session screen runs the same scoring without a camera, including in `npm run web`. On the web preview, **Upload from this laptop** reads a local video in the browser. The file is not sent anywhere. The live camera still needs the Android or iOS build.

`npm test` checks the geometry and the six sample athletes.
