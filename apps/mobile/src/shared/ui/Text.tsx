import { Text as RNText, type TextProps as RNTextProps } from "react-native";
import { colors, typography } from "./tokens";

export interface TextProps extends RNTextProps {
  variant?: keyof typeof typography;
  tone?: "default" | "muted" | "onStatus";
}

const TONES = { default: colors.text, muted: colors.textMuted, onStatus: colors.onStatus } as const;

export function Text({ variant = "body", tone = "default", style, ...props }: TextProps) {
  return <RNText style={[typography[variant], { color: TONES[tone] }, style]} {...props} />;
}
