import { Modal, StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { Text } from "./Text";
import { colors, spacing } from "./tokens";

export interface ReasonDialogProps<R extends string> {
  visible: boolean;
  title: string;
  body: string;
  reasons: readonly { value: R; label: string }[];
  /** Mientras se envía, bloquea los motivos. */
  loading?: boolean;
  /** Error del último intento: se ve sin cerrar el diálogo. */
  error?: string | null;
  closeLabel: string;
  onSelect: (reason: R) => void;
  onClose: () => void;
}

/** Diálogo «¿por qué?»: un toque en el motivo confirma la acción (rechazar, cancelar, liberar…). */
export function ReasonDialog<R extends string>({ visible, title, body, reasons, loading = false, error, closeLabel, onSelect, onClose }: ReasonDialogProps<R>) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text variant="title">{title}</Text>
          <Text tone="muted">{body}</Text>
          {error && <Notice message={error} />}
          {reasons.map((r) => (
            <Button key={r.value} label={r.label} variant="secondary" loading={loading} onPress={() => onSelect(r.value)} />
          ))}
          <Button label={closeLabel} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.4)" },
  dialog: { gap: spacing.sm, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.background },
});
