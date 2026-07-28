import { Alert } from 'react-native'

/**
 * Single-button alert with a Chinese dismiss label.
 *
 * `Alert.alert(title, message)` without a button array renders the platform
 * default, which is「OK」even on a zh-Hans device — wrong for a CN-first app,
 * and an unstable target for the Maestro flows.
 */
export function notify(title: string, message?: string): void {
  Alert.alert(title, message, [{ text: '好' }])
}
