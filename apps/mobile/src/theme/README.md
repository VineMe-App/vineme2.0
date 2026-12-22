# Mobile theme

> **Summary.** The mobile app's design tokens and theme provider. How VineMe should look is set in [`DESIGN.md`](../../../../DESIGN.md), the source of truth. How a design change reaches this folder is in [Design to code](../../../../docs/guides/design-system.md).

The theme doesn't match `DESIGN.md` everywhere yet (see "Where this applies" there). If the two disagree, keep the theme value and flag it, rather than hard-coding the `DESIGN.md` value.

## What's here

| Folder | What it holds |
| --- | --- |
| `tokens/` | Colours, typography, spacing, border radius, shadows and animation values |
| `themes/` | The light and dark themes built from those tokens |
| `provider/` | `ThemeProvider` and the `useTheme` hook |
| `examples/` | Small example screens for the theme and fonts |

Shared components that use the theme live in [`src/components/ui/`](../components/ui/README.md).

## Using it

Read tokens from the theme in a component. Never hard-code a colour, font size, spacing or radius.

```tsx
import { useTheme } from '@/theme/provider/useTheme';

function Example() {
  const { theme } = useTheme();
  return (
    <View
      style={{
        padding: theme.spacing[4],
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.surface.primary,
      }}
    >
      <Text variant="body">Hello</Text>
    </View>
  );
}
```

For text, use the `Text` component and its variants from `src/components/ui/` rather than setting font sizes.

If a value you need is in `DESIGN.md` but not in the theme, add it to `tokens/` and use it from there ("Rules for agents" 1 in `DESIGN.md`).

To see every token and shared component in light and dark, open the design system showcase (`/dev/design-system`) from the DevTools overlay (🐞 button) → Styles tab. See [the dev app guide](../../../../docs/guides/mobile-dev-app.md#design-system-showcase).
