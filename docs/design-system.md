---
name: "GlassPulse Remote"
description: "Minimalist dark glassmorphism design system for a mobile-first media remote control web app."
---

## Overview

GlassPulse Remote is a mobile-first, dark-mode glassmorphic design system crafted for **Brave YouTube Remote**. It transforms a dense desktop-style control panel into a calm, thumb-friendly mobile companion with frosted translucent surfaces, subtle hairline borders, and effortless visual hierarchy.

- **Style:** Minimalism meets Glassmorphism — deep obsidian ambient canvas (`#111317`) layered with frosted translucent glass cards (`backdrop-blur-xl`), restrained color accents, and generous breathing room.
- **Audience & Goal:** Users controlling YouTube playback on their desktop Brave browser from a smartphone, needing instant one-handed access to playback, voice commands, and quick search without visual clutter.
- **Theme Polarity:** Dark mode by default, using deep obsidian neutrals rather than pure black to prevent light-text halation and let translucent glass layers breathe.

## Colors

The palette uses the exact **theme-color** swatch (`#131313`, `#FAECED`, `#E3F212`, `#FC430F`) in a **Glass + Neon** aesthetic: a deep charcoal-black canvas (`#131313`) with soft blush-white typography (`#FAECED`), hyper neon orange-red (`#FC430F`) for primary playback actions, and electric acid-lime (`#E3F212`) for neon highlights, voice gradients, and active connection/automation states.

- **Primary (Neon Orange-Red `#FC430F`):** Reserved for primary playback actions (`หยุด` / `เล่นทันที`), active progress bars, and glowing transport controls.
- **Secondary / Tertiary (Electric Acid-Lime `#E3F212`):** Dedicated to neon highlights, active connection badges (`เชื่อมต่อแล้ว`), enabled automation toggles, and the orange-to-acid-lime voice command gradient.
- **Text & Foreground (`#FAECED`):** Soft blush-white foreground for crisp legibility on dark translucent glass.
- **Glass + Neon Surfaces:** Translucent charcoal surfaces (`#1C1B1B`) with `backdrop-blur-xl`, crisp subtle borders (`border-white/10`), and restrained neon edge glows (`#FC430F` / `#E3F212`).

```yaml
colors:
  light:
    primary: "#B02700"
    on-primary: "#FFFFFF"
    primary-container: "#DC3400"
    on-primary-container: "#FFFBFF"
    secondary: "#5C6300"
    on-secondary: "#FFFFFF"
    secondary-container: "#DCEA00"
    on-secondary-container: "#616800"
    tertiary: "#005EA4"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#0077CE"
    on-tertiary-container: "#FDFCFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FCF9F8"
    on-background: "#1C1B1B"
    surface: "#FCF9F8"
    surface-dim: "#DCD9D9"
    surface-bright: "#FCF9F8"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F6F3F2"
    surface-container: "#F0EDEC"
    surface-container-high: "#EBE7E7"
    surface-container-highest: "#E5E2E1"
    on-surface: "#1C1B1B"
    surface-variant: "#FFDAD2"
    on-surface-variant: "#5D4038"
    outline: "#926F67"
    outline-variant: "#E7BDB3"
    inverse-surface: "#313030"
    inverse-on-surface: "#F3F0EF"
    inverse-primary: "#FFB4A2"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#FC430F"
    on-primary: "#131313"
    primary-container: "#FC430F"
    on-primary-container: "#131313"
    secondary: "#E3F212"
    on-secondary: "#131313"
    secondary-container: "#E3F212"
    on-secondary-container: "#131313"
    tertiary: "#E3F212"
    on-tertiary: "#131313"
    tertiary-container: "#E3F212"
    on-tertiary-container: "#131313"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#131313"
    on-background: "#FAECED"
    surface: "#131313"
    surface-dim: "#131313"
    surface-bright: "#393939"
    surface-container-lowest: "#0E0E0E"
    surface-container-low: "#1C1B1B"
    surface-container: "#201F1F"
    surface-container-high: "#2A2A2A"
    surface-container-highest: "#353534"
    on-surface: "#FAECED"
    surface-variant: "#5D4038"
    on-surface-variant: "#E7BDB3"
    outline: "#AD887F"
    outline-variant: "#5D4038"
    inverse-surface: "#FAECED"
    inverse-on-surface: "#313030"
    inverse-primary: "#B42900"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

A three-role font pairing optimized for Thai and Latin bilingual legibility on mobile screens: **Quicksand** for geometric app titles and headers, **Noto Sans Thai** for crisp Thai track titles, labels, and body copy, and **Space Mono** for tabular timestamps and volume percentages.

```yaml
typography:
  display-lg:
    fontFamily: "Quicksand"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Quicksand"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Noto Sans Thai"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Noto Sans Thai"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Noto Sans Thai"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Noto Sans Thai"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Noto Sans Thai"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Noto Sans Thai"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Noto Sans Thai"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

A single-column **Fluid Grid** built for mobile viewports (`390px` primary target, scaling cleanly up to `448px` centered container on larger viewports). Uses a strict `4px` / `8px` spacing scale with generous vertical gaps between glass modules so every control is easy to tap with one thumb.

- **Touch Targets:** Primary playback and voice buttons maintain at least `44px` height (`min-h-[44px]`).
- **Grouping:** Related controls live inside a single frosted glass module separated by subtle spacing rather than nested boxed borders.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is established through **Glassmorphism** and subtle tonal contrast rather than heavy drop shadows:

- **Canvas Layer:** Deep obsidian background (`dark-surface`) with soft, restrained ambient radial glow behind the main player card.
- **Glass Card Layer:** Translucent surface (`bg-dark-surface-container-low/70`) with `backdrop-blur-xl` and a crisp `1px` top/outer hairline border (`border-white/10`) to catch light like frosted glass.
- **Interactive Pill Layer:** Elevated translucent pills (`bg-dark-surface-container-high/80`) for secondary controls and toggles, while primary CTAs use solid saturated fills (`bg-dark-primary-container`) to anchor the eye.

## Shapes

Soft, approachable rounded geometry tuned for mobile touch ergonomics. Outer glass cards use large `24px` (`xl`) radii, while nested buttons and inputs step down proportionally (`16px` `lg` or `9999px` `full` pills) so concentric corners feel harmonious.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, tactile, and responsive to touch:

- **Touch Feedback:** Buttons scale subtly on active press (`active:scale-95`) and transition opacity/color within `100ms` so remote commands feel immediate.
- **Restraint:** Avoid continuous decorative animations; only active status indicators or voice-listening states carry subtle visual emphasis.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Language & Tone:** Concise, natural Thai for all UI labels and status indicators (`เชื่อมต่อ Brave แล้ว`, `กำลังเล่นบน BRAVE`, `พร้อมฟัง`, `เล่นทันที`), paired with English technical terms where standard (`Brave`, `Auto-Duck`, `TTS`, `Lo-fi`).
- **Action Labels:** Short verb-first Thai labels (`หยุด`, `ก่อนหน้า`, `ถัดไป`, `ข้ามโฆษณา`, `กดเพื่อสั่งด้วยเสียง`, `เล่นทันที`).
- **No Emojis as Icons:** Replace raw emojis from the legacy UI with uniform `Material Symbols Outlined` icons for a clean, minimal aesthetic.
- **Numbers & Timestamps:** Always use `tabular-nums` with `Space Mono` for playback timestamps (`0:51`, `4:16`) and volume levels (`50%`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
