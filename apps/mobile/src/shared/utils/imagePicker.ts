import { Platform } from 'react-native';
import { logger } from './logger';

export async function pickImageFromDevice(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (file) {
          const url = URL.createObjectURL(file);
          resolve(url);
        } else {
          resolve(null);
        }
      };
      input.click();
    });
  }

  try {
    // Loaded on demand so a build without the module still starts.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImagePicker = require('expo-image-picker');
    // The system photo picker needs no storage permission: the user picks one photo and only that photo is shared.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      // Light enough to send on a weak connection, still easy to read.
      quality: 0.5,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      return result.assets[0].uri;
    }
  } catch (e) {
    logger.warn('Image picker error:', e);
  }

  return null;
}
