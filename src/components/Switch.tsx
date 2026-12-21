import React, { useEffect, useRef } from 'react';
import { Animated, Pressable } from 'react-native';
import { useTheme } from '../design/ThemeProvider';

export function Switch({ value, onValueChange, label }: { value: boolean; onValueChange?: (next: boolean) => void; label: string }) {
  const theme = useTheme();
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;
  const reduce = theme.glass.reason.length > 0 ? false : false;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: reduce ? 0 : 200,
      useNativeDriver: false,
    }).start();
  }, [value, progress, reduce]);

  const trackColor = progress.interpolate({ inputRange: [0, 1], outputRange: [theme.colors.fill, theme.colors.success] });
  const translate = progress.interpolate({ inputRange: [0, 1], outputRange: [2, 22] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange?.(!value)}
      style={{ justifyContent: 'center' }}
    >
      <Animated.View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: trackColor, justifyContent: 'center' }}>
        <Animated.View
          style={{
            width: 27,
            height: 27,
            borderRadius: 14,
            backgroundColor: '#FFFFFF',
            transform: [{ translateX: translate }],
            shadowColor: '#000',
            shadowOpacity: 0.15,
            shadowRadius: 3,
            shadowOffset: { width: 0, height: 1 },
            elevation: 2,
          }}
        />
      </Animated.View>
    </Pressable>
  );
}
