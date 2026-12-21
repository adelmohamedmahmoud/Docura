import React from 'react';
import { Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Icon, type IconName } from '../components/Icon';
import { Glass } from '../components/Glass';
import { GroupLabel } from '../components/SectionHeader';
import { SegmentedControl } from '../components/SegmentedControl';
import { Switch } from '../components/Switch';
import { useSettings, type ThemeMode } from '../state/settingsStore';
import { accents, type AccentName } from '../design/tokens';
import type { GlassMode } from '../design/glass';
import type { Language, StringKey } from '../i18n/strings';
import { profile } from '../services/profile';
import { kindColor } from '../components/Thumbnail';

export function SettingsScreen({ onOpenTrash }: { onOpenTrash?: () => void } = {}) {
  const theme = useTheme();
  const { t } = useI18n();
  const settings = useSettings();

  return (
    <Screen>
      <View style={{ paddingHorizontal: theme.spacing.xxl }}>
        <Text variant="largeTitle">{t('settings.title')}</Text>
      </View>

      {/* General */}
      <GroupLabel>{t('settings.general')}</GroupLabel>
      <Card>
        <Row label={t('settings.language')} first>
          <SegmentedControl<Language>
            compact
            value={settings.language}
            onChange={settings.setLanguage}
            options={[
              { value: 'ar', label: t('settings.language.ar') },
              { value: 'en', label: t('settings.language.en') },
            ]}
          />
        </Row>
      </Card>

      {/* Appearance */}
      <GroupLabel>{t('settings.appearance')}</GroupLabel>
      <Card>
        <Row label={t('settings.theme')} icon="sun" first>
          <SegmentedControl<ThemeMode>
            compact
            value={settings.themeMode}
            onChange={settings.setThemeMode}
            options={[
              { value: 'light', label: t('settings.theme.light') },
              { value: 'dark', label: t('settings.theme.dark') },
              { value: 'system', label: t('settings.theme.system') },
            ]}
          />
        </Row>

        <Row label={t('settings.glass')} icon="sparkles">
          <SegmentedControl<GlassMode>
            compact
            value={settings.glassMode}
            onChange={settings.setGlassMode}
            options={[
              { value: 'standard', label: t('settings.glass.standard') },
              { value: 'liquid', label: t('settings.glass.liquid') },
              { value: 'adaptive', label: t('settings.glass.adaptive') },
            ]}
          />
        </Row>

        {/* Live preview of the current glass mode */}
        <View style={{ paddingHorizontal: theme.spacing.xl, paddingBottom: theme.spacing.xl }}>
          <GlassPreview />
        </View>

        <View style={{ paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.lg }}>
          <View style={{ flexDirection: theme.row, alignItems: 'center', marginBottom: theme.spacing.md }}>
            <View style={{ marginEnd: theme.spacing.md }}>
              <Icon name="pen" size={15} color={theme.colors.textSecondary} strokeWidth={1.9} />
            </View>
            <Text variant="callout" style={{ fontWeight: '500' }}>
              {t('settings.accent')}
            </Text>
          </View>
          <View style={{ flexDirection: theme.row, justifyContent: 'space-between' }}>
            {(Object.keys(accents) as AccentName[]).map((name) => {
              const selected = settings.accent === name;
              return (
                <Pressable
                  key={name}
                  onPress={() => settings.setAccent(name)}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: accents[name][theme.scheme],
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: selected ? 2 : 0,
                    borderColor: theme.colors.background,
                  }}
                >
                  {selected ? <Icon name="check" size={12} color="#fff" strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        <Row label={t('settings.fontScale')} icon="type">
          <View style={{ flexDirection: theme.row, gap: theme.spacing.sm }}>
            {([0.9, 1, 1.15] as const).map((scale) => {
              const selected = Math.abs(settings.fontScale - scale) < 0.01;
              return (
                <Pressable
                  key={scale}
                  onPress={() => settings.setFontScale(scale)}
                  accessibilityRole="button"
                  accessibilityLabel={`${Math.round(scale * 100)}%`}
                  style={{
                    flex: 1,
                    height: theme.control.sm,
                    borderRadius: theme.radius.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? theme.colors.surfacePrimary : theme.colors.fill,
                    ...(selected && theme.scheme === 'light'
                      ? { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }
                      : {}),
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12 * scale + 2,
                      lineHeight: 12 * scale + 6,
                      fontWeight: '600',
                      color: selected ? theme.colors.accent : theme.colors.textSecondary,
                    }}
                  >
                    A
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Row>
      </Card>

      {/* Performance */}
      <GroupLabel>{t('settings.performance')}</GroupLabel>
      <Card>
        <ToggleRow label={t('settings.reduceMotion')} icon="battery" value={settings.reduceMotion} onChange={() => settings.toggle('reduceMotion')} first />
        <ToggleRow
          label={t('settings.reduceTransparency')}
          icon="eye"
          value={settings.reduceTransparency}
          onChange={() => settings.toggle('reduceTransparency')}
        />
        <ToggleRow label={t('settings.batterySaver')} icon="battery" value={settings.batterySaver} onChange={() => settings.toggle('batterySaver')} />
      </Card>

      {/* Reading */}
      <GroupLabel>{t('settings.reading')}</GroupLabel>
      <Card>
        <ToggleRow
          label={t('settings.rememberPosition')}
          icon="clock"
          value={settings.rememberLastPosition}
          onChange={() => settings.toggle('rememberLastPosition')}
          first
        />
      </Card>

      {/* Privacy */}
      <GroupLabel>{t('settings.privacy')}</GroupLabel>
      <Card>
        <ToggleRow label={t('settings.biometric')} icon="lock" value={settings.biometricLock} onChange={() => settings.toggle('biometricLock')} first />
        <ToggleRow label={t('settings.localOnly')} icon="shield" value={settings.localOnly} onChange={() => settings.toggle('localOnly')} />
      </Card>

      {/* Library */}
      <GroupLabel>{t('settings.library')}</GroupLabel>
      <Card>
        <LinkRow label={t('trash.title')} value={t('settings.trashValue')} first onPress={onOpenTrash} />
      </Card>

      {/* About */}
      <GroupLabel>{t('settings.about')}</GroupLabel>
      <Card>
        <LinkRow label={t('settings.version')} value={`${profile.appVersion} (${profile.buildNumber})`} first />
        <LinkRow label={t('settings.licenses')} />
        <LinkRow label={t('settings.privacyPolicy')} />
        <LinkRow label={t('settings.terms')} />
        <LinkRow label={t('settings.support')} />
      </Card>

      <Text variant="caption2" color="tertiary" center style={{ marginTop: theme.spacing.xxl }}>
        {`DOCURA ${profile.appVersion} · ${t('app.tagline')}`}
      </Text>
    </Screen>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginHorizontal: theme.spacing.xxl,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surfacePrimary,
        borderWidth: 1,
        borderColor: theme.colors.separator,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

/**
 * An icon and its label as one unit: a fixed gap between them, the label allowed to shrink
 * and wrap, and the icon never drawn over the text, whatever the length of the label.
 */
function LabelWithIcon({
  icon,
  label,
  size = 18,
  weight = '500',
}: {
  icon: IconName;
  label: string;
  size?: number;
  weight?: '400' | '500' | '600';
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: theme.row, alignItems: 'center', flexShrink: 1, minWidth: 0, gap: theme.spacing.lg }}>
      <Icon name={icon} size={size} color={theme.colors.accent} strokeWidth={1.9} />
      <Text variant="callout" style={{ flexShrink: 1, fontWeight: weight }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

function Row({ label, icon, children, first }: { label: string; icon?: IconName; children: React.ReactNode; first?: boolean }) {
  const theme = useTheme();
  return (
    <View>
      {!first ? <Separator /> : null}
      <View style={{ paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.lg }}>
        <View style={{ flexDirection: theme.row, alignItems: 'center', marginBottom: theme.spacing.md }}>
          {icon ? <LabelWithIcon icon={icon} label={label} size={15} /> : (
            <Text variant="callout" style={{ fontWeight: '500' }}>
              {label}
            </Text>
          )}
        </View>
        {children}
      </View>
    </View>
  );
}

function ToggleRow({
  label,
  icon,
  value,
  onChange,
  first,
}: {
  label: string;
  icon: IconName;
  value: boolean;
  onChange: () => void;
  first?: boolean;
}) {
  const theme = useTheme();
  return (
    <View>
      {!first ? <Separator /> : null}
      <View
        style={{
          flexDirection: theme.row,
          alignItems: 'center',
          paddingHorizontal: theme.spacing.xl,
          paddingVertical: theme.spacing.lg,
          minHeight: 52,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, marginEnd: theme.spacing.lg }}>
          <LabelWithIcon icon={icon} label={label} />
        </View>
        <Switch value={value} onValueChange={onChange} label={label} />
      </View>
    </View>
  );
}

function LinkRow({ label, value, first, onPress }: { label: string; value?: string; first?: boolean; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <View>
      {!first ? <Separator /> : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => ({
          flexDirection: theme.row,
          alignItems: 'center',
          paddingHorizontal: theme.spacing.xl,
          paddingVertical: theme.spacing.lg,
          minHeight: 48,
          backgroundColor: pressed ? theme.colors.fill : 'transparent',
        })}
      >
        <Text variant="callout" style={{ flex: 1 }}>
          {label}
        </Text>
        {value ? (
          <Text variant="callout" color="secondary">
            {value}
          </Text>
        ) : (
          <View style={{ transform: [{ scaleX: theme.isRTL ? -1 : 1 }] }}>
            <Icon name="chevronRight" size={14} color={theme.colors.textTertiary} strokeWidth={2.2} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

function Separator() {
  const theme = useTheme();
  return <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: theme.spacing.xl }} />;
}

/**
 * Live glass preview: the same glass primitive used by the tab bar, laid over a
 * sample of DOCURA's own surfaces, so what the user sees is what the app does.
 */
function GlassPreview() {
  const theme = useTheme();
  const { t } = useI18n();
  const reasonKey = `settings.glass.reason.${theme.glass.reasonKey}` as StringKey;

  return (
    // Tall enough for the glass panel to sit inside the card: the panel overlaps the sample
    // rows rather than being clipped by the card's bottom edge.
    <View
      style={{
        borderRadius: theme.radius.md,
        overflow: 'hidden',
        backgroundColor: theme.colors.surfaceSecondary,
        minHeight: 190,
        justifyContent: 'flex-start',
      }}
    >
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <View style={{ flexDirection: theme.row, alignItems: 'center', gap: theme.spacing.md }}>
          <View style={{ width: 26, height: 32, borderRadius: 5, backgroundColor: kindColor('pdf'), opacity: 0.85 }} />
          <View style={{ flex: 1, gap: 5 }}>
            <View style={{ height: 7, width: '62%', borderRadius: 4, backgroundColor: theme.colors.textTertiary, opacity: 0.5 }} />
            <View style={{ height: 5, width: '38%', borderRadius: 4, backgroundColor: theme.colors.textTertiary, opacity: 0.3 }} />
          </View>
        </View>
        <View style={{ flexDirection: theme.row, alignItems: 'center', gap: theme.spacing.md }}>
          <View style={{ width: 26, height: 32, borderRadius: 5, backgroundColor: kindColor('docx'), opacity: 0.85 }} />
          <View style={{ flex: 1, gap: 5 }}>
            <View style={{ height: 7, width: '74%', borderRadius: 4, backgroundColor: theme.colors.textTertiary, opacity: 0.5 }} />
            <View style={{ height: 5, width: '30%', borderRadius: 4, backgroundColor: theme.colors.textTertiary, opacity: 0.3 }} />
          </View>
        </View>
      </View>

      <Glass
        cornerRadius={theme.radius.md}
        intensity="panel"
        style={{
          position: 'absolute',
          left: theme.spacing.md,
          right: theme.spacing.md,
          bottom: theme.spacing.md,
          padding: theme.spacing.lg,
        }}
      >
        <Text variant="footnote" style={{ fontWeight: '600' }}>
          {t('settings.glass.preview')}
        </Text>
        <Text variant="caption2" color="secondary" style={{ marginTop: 2 }} numberOfLines={2}>
          {t(reasonKey)}
        </Text>
      </Glass>
    </View>
  );
}

export default SettingsScreen;
