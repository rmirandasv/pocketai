/**
 * App local con Qwen en el dispositivo.
 *
 * @format
 */

import React, {useState} from 'react';
import {
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';

import {AppProvider} from './src/state/AppState';
import {ChatScreen} from './src/ui/ChatScreen';
import {DeviceScreen} from './src/ui/DeviceScreen';
import {ModelScreen} from './src/ui/ModelScreen';
import {palette, space} from './src/ui/theme';

type Tab = 'chat' | 'modelos' | 'dispositivo';

const TABS: Array<{id: Tab; label: string}> = [
  {id: 'chat', label: 'Chat'},
  {id: 'modelos', label: 'Modelos'},
  {id: 'dispositivo', label: 'Equipo'},
];

function App() {
  const isDarkMode = useColorScheme() === 'dark';

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <AppProvider>
        <AppContent />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const safeAreaInsets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('chat');

  return (
    <View style={[styles.container, {paddingTop: safeAreaInsets.top}]}>
      <View style={styles.body}>
        {tab === 'chat' && (
          <ChatScreen onOpenModels={() => setTab('modelos')} />
        )}
        {tab === 'modelos' && <ModelScreen />}
        {tab === 'dispositivo' && <DeviceScreen />}
      </View>

      <View style={[styles.tabBar, {paddingBottom: safeAreaInsets.bottom}]}>
        {TABS.map(item => (
          <Pressable
            key={item.id}
            style={styles.tab}
            onPress={() => setTab(item.id)}>
            <Text
              style={[styles.tabLabel, tab === item.id && styles.tabLabelActive]}>
              {item.label}
            </Text>
            {tab === item.id && <View style={styles.tabDot} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: palette.bg},
  body: {flex: 1},
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: palette.border,
    backgroundColor: palette.surface,
    paddingTop: space.sm,
  },
  tab: {flex: 1, alignItems: 'center', paddingVertical: space.xs},
  tabLabel: {color: palette.textDim, fontSize: 13, fontWeight: '600'},
  tabLabelActive: {color: palette.accent},
  tabDot: {
    marginTop: 4,
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: palette.accent,
  },
});

export default App;
