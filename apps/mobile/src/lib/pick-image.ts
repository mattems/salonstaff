import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';

import type { UploadFile } from '@/lib/api';
import { toUploadBlob } from '@/lib/upload-file';

/** The API takes JPG, PNG, WebP or HEIC up to 8MB. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export class ImageTooBigError extends Error {
  constructor() {
    super('That photo is over 8MB. Try a smaller one.');
  }
}

type Source = 'camera' | 'library';

/** Take a photo or choose one: null if they cancelled. */
function askSource(): Promise<Source | null> {
  return new Promise((resolve) => {
    // The web has no camera choice here: its file picker offers one where it can.
    if (Platform.OS === 'web') {
      resolve('library');
      return;
    }
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Take photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 },
        (i) => resolve(i === 0 ? 'camera' : i === 1 ? 'library' : null),
      );
      return;
    }
    Alert.alert(
      'Add a photo',
      undefined,
      [
        { text: 'Take photo', onPress: () => resolve('camera') },
        { text: 'Choose from library', onPress: () => resolve('library') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

/** Asks to use the camera. Refused: says so, with a way to Settings, and answers false. */
async function cameraAllowed(): Promise<boolean> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (granted) return true;
  Alert.alert(
    'Camera access is off',
    'Allow Salon Staff to use the camera in Settings, or choose a photo from your library.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => void Linking.openSettings() },
    ],
  );
  return false;
}

/**
 * Photos from the library (several at once, up to `limit`, in the order they tapped them) or one
 * from the camera (they choose), ready to upload. Empty if they cancelled. Any over 8MB are left
 * out and counted in `tooBig`.
 */
export async function pickImages(limit: number): Promise<{ files: UploadFile[]; tooBig: number }> {
  const source = await askSource();
  if (!source) return { files: [], tooBig: 0 };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    if (!(await cameraAllowed())) return { files: [], tooBig: 0 };
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsMultipleSelection: limit > 1,
      selectionLimit: limit,
      orderedSelection: true,
    });
  }
  if (result.canceled) return { files: [], tooBig: 0 };
  const fits = result.assets.filter((a) => !a.fileSize || a.fileSize <= MAX_IMAGE_BYTES);
  const files = fits
    .slice(0, limit)
    .map((a) => toUploadBlob({ uri: a.uri, name: a.fileName ?? 'photo.jpg', file: a.file }));
  return { files, tooBig: result.assets.length - fits.length };
}

/**
 * A photo from the camera or the library (they choose), ready to upload, or null if they
 * cancelled.
 */
export async function pickImage(options: { square?: boolean } = {}): Promise<UploadFile | null> {
  const source = await askSource();
  if (!source) return null;

  const pickerOptions: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: !!options.square,
    aspect: options.square ? [1, 1] : undefined,
    quality: 0.85,
  };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    if (!(await cameraAllowed())) return null;
    result = await ImagePicker.launchCameraAsync(pickerOptions);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(pickerOptions);
  }

  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) throw new ImageTooBigError();
  return toUploadBlob({ uri: asset.uri, name: asset.fileName ?? 'photo.jpg', file: asset.file });
}
