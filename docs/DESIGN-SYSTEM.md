# DOCURA design system

## Colour tokens (exact)

| Token | Light | Dark |
| --- | --- | --- |
| background | `#F5F5F7` | `#000000` |
| surfacePrimary | `#FFFFFF` | `#1C1C1E` |
| surfaceSecondary | `#F0F0F2` | `#2C2C2E` |
| textPrimary | `#1D1D1F` | `#F5F5F7` |
| textSecondary | `#86868B` | `#98989D` |
| accent | `#007AFF` | `#0A84FF` |
| separator | `#D2D2D7` | `#38383A` |

Derived tokens: `textTertiary`, `separatorStrong`, `fill` (the 12% neutral used for
controls), `accentSoft` (10–18% accent for tinted chips), `success/warning/error/info`
(Apple system colours, light and dark variants), `scrim`, and the glass trio
`glassTint / glassBorder / glassSpecular`.

Seven accents are selectable (blue, purple, teal, green, orange, pink, graphite); each has a
light and dark value so contrast holds in both schemes.

## Typography

Eleven steps, SF-Pro-inspired proportions, Inter for Latin and IBM Plex Sans Arabic for
Arabic (both bundled, OFL). Arabic drops negative tracking, which would break the script's
joining forms.

| Variant | Size / line | Weight |
| --- | --- | --- |
| largeTitle | 34 / 40 | 700 |
| title1 | 28 / 34 | 700 |
| title2 | 22 / 28 | 700 |
| title3 | 20 / 25 | 600 |
| headline | 17 / 22 | 600 |
| body | 17 / 23 | 400 |
| callout | 16 / 21 | 400 |
| subhead | 15 / 20 | 400 |
| footnote | 13 / 18 | 400 |
| caption1 | 12 / 16 | 400 |
| caption2 | 11 / 14 | 500 |

Text size is user-adjustable in Settings (0.9× / 1× / 1.15×) and scales size and line height
together.

## Spacing and shape

Spacing is a 4-pt scale: 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64.
Radii: 6, 10, 14, 18, 22, 28, card 20, sheet 28, pill 999.
Minimum touch target 44 pt; shadow presets are deliberately soft (6–10% opacity).

## Liquid Glass

Three modes, one resolver (`design/glass.ts`):

| Mode | Behaviour |
| --- | --- |
| Standard | Solid surfaces, no blur, no specular. Cheapest. |
| Liquid Glass | Real backdrop blur (30 px), 1.35× saturation, luminous 1 px border, top specular highlight. |
| Adaptive | Full effects only when the device can afford them; otherwise identical layout with solid surfaces. |

Overrides, in order of precedence: **reduce transparency** (always wins) → **battery saver**
(pauses blur, keeps the luminous edge in Liquid mode) → **API level below 31** (Adaptive
refuses blur; Android's RenderEffect only exists from API 31) → mode default.

Every resolved state carries a `reason` string, which Settings displays under the live
preview. The user can always turn glass off and see why it changed.

Glass is applied only to chrome: the floating tab bar, the search circle, floating selection
toolbars, and the storage/preview panels. Never to list rows.

## RTL and localisation

Arabic is the default language. Rather than relying on platform mirroring, the theme exposes
`row` (`row-reverse` on Android, `row` on web where the document direction already mirrors)
and `textAlign`, so every layout is explicit. Numerals are formatted with `Intl` per locale
(Arabic-Indic in Arabic), including relative dates.
