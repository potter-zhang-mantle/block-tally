import { colors, space, typography } from '@/lib/theme'
import { Link, Stack } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: '页面不存在' }} />
      <View style={styles.root}>
        <Text style={styles.title}>找不到这个页面</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>回到首页</Text>
        </Link>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    backgroundColor: colors.canvas,
  },
  title: { ...typography.titleSm, fontSize: 18, fontWeight: '700', color: colors.ink },
  link: { marginTop: space.lg, paddingVertical: space.md },
  linkText: { ...typography.bodyStrong, color: colors.accent },
})
