import React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { Text } from './Text';

export type SearchFieldProps = {
  value?: string;
  placeholder: string;
  onChangeText?: (value: string) => void;
  onPress?: () => void;
  editable?: boolean;
  /** Focus the field as soon as the screen opens, so typing goes into it without a tap. */
  autoFocus?: boolean;
  onSubmit?: () => void;
};

export function SearchField({ value, placeholder, onChangeText, onPress, editable = true, autoFocus = false, onSubmit }: SearchFieldProps) {
  const theme = useTheme();
  const height = 44;

  const body = (
    <View style={{ flexDirection: theme.row, alignItems: 'center', height, paddingHorizontal: theme.spacing.lg }}>
      <Icon name="search" size={17} color={theme.colors.textSecondary} strokeWidth={2.1} />
      {editable ? (
        <TextInput
          value={value}
          autoFocus={autoFocus}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textSecondary}
          returnKeyType="search"
          style={[
            theme.type.callout,
            {
              flex: 1,
              marginStart: theme.spacing.md,
              color: theme.colors.textPrimary,
              textAlign: theme.textAlign,
              padding: 0,
            },
          ]}
        />
      ) : (
        <Text variant="callout" color="secondary" style={{ flex: 1, marginStart: theme.spacing.md }}>
          {placeholder}
        </Text>
      )}
      {value ? (
        <Pressable onPress={() => onChangeText?.('')} hitSlop={theme.hitSlop}>
          <Icon name="close" size={15} color={theme.colors.textSecondary} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );

  if (!editable && onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="search">
        <Glass cornerRadius={theme.radius.pill} intensity="chip" style={{ marginHorizontal: theme.spacing.xxl }}>
          {body}
        </Glass>
      </Pressable>
    );
  }

  return (
    <Glass cornerRadius={theme.radius.pill} intensity="chip" style={{ marginHorizontal: theme.spacing.xxl }}>
      {body}
    </Glass>
  );
}
