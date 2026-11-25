import { Platform, useColorScheme } from 'react-native';

const light = {
  paper: '#F7F4ED',
  ink: '#192336',
  secondary: '#555C63',
  line: '#DAD7CF',
  surface: '#FFFCF6',
  muted: '#E9E6DE',
  button: '#192336',
  buttonText: '#FFFDF8',
  active: '#225347',
  activeWash: '#DCE9DF',
  frozen: '#354F6D',
  frozenWash: '#DEE7EE',
  error: '#853828',
};

const dark = {
  paper: '#181B20',
  ink: '#F4F1EA',
  secondary: '#B8BABD',
  line: '#383C42',
  surface: '#20252C',
  muted: '#30353D',
  button: '#F4F1EA',
  buttonText: '#172234',
  active: '#B7DFCB',
  activeWash: '#253E34',
  frozen: '#CBDDEF',
  frozenWash: '#2F3C4B',
  error: '#FFC4AD',
};

export function usePalette() {
  return useColorScheme() === 'dark' ? dark : light;
}

export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
