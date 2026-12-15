import { View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Blocked } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Body, Button } from "../ui";

export const blocksKey = ["blocks"] as const;

/** People you've blocked, with a way to undo it (website: BlockedList). */
export function BlockedList() {
  const c = useColors();
  const qc = useQueryClient();
  const { data: rows } = useQuery({ queryKey: blocksKey, queryFn: () => api<Blocked[]>("/blocks").catch(() => [] as Blocked[]) });

  async function unblock(id: string) {
    await api(`/blocks/${id}`, { method: "DELETE" }).catch(() => {});
    await qc.invalidateQueries({ queryKey: blocksKey });
    await qc.invalidateQueries({ queryKey: ["matches"] });
  }

  if (!rows) return null;
  if (!rows.length)
    return (
      <Body size={14} muted>
        You haven't blocked anyone.
      </Body>
    );
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
          <Body size={14} style={{ flex: 1 }}>
            <Body size={14} weight="semi">
              {r.firstName ?? "Someone"}
            </Body>
            <Body size={14} muted>
              {` · blocked ${new Date(r.blockedAt).toLocaleDateString()}`}
            </Body>
          </Body>
          <Button title="Unblock" variant="link" accessibilityLabel={`Unblock ${r.firstName ?? "Someone"}`} onPress={() => unblock(r.id)} />
        </View>
      ))}
    </View>
  );
}
