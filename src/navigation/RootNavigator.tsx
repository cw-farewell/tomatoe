import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { TodoScreen } from '../screens/TodoScreen';
import { StatsScreen } from '../screens/StatsScreen';
import { colors } from '../theme';

export type RootTabParamList = {
  Todos: undefined;
  Stats: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

export function RootNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            height: 64,
            paddingBottom: 8,
            paddingTop: 8,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '800',
          },
        }}
      >
        <Tab.Screen
          component={TodoScreen}
          name="Todos"
          options={{
            title: '待办',
            tabBarIcon: ({ color }) => (
              <Text style={{ color, fontSize: 20, fontWeight: '900' }}>✓</Text>
            ),
          }}
        />
        <Tab.Screen
          component={StatsScreen}
          name="Stats"
          options={{
            title: '统计',
            tabBarIcon: ({ color }) => (
              <Text style={{ color, fontSize: 18, fontWeight: '900' }}>∑</Text>
            ),
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
