// While the rep is on duty (tracking running), location must stay on.
// If GPS is switched off or permission is changed, this covers the whole app until it is fixed,
// and the server is told at once (manager gets a WhatsApp alert after a few minutes).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../config";
import { Button, s } from "./ui";
import { askToTurnOnGps, isTracking, permissionState, PermissionState, reportIssue, sendHeartbeat } from "../tracking/tracking";

export default function TrackingGuard({ children }: { children: React.ReactNode }) {
  const [problem, setProblem] = useState<PermissionState | null>(null);
  const last = useRef<PermissionState | null>(null);

  const check = useCallback(async () => {
    if (!(await isTracking())) { setProblem(null); last.current = null; return; }
    const p = await permissionState();
    const bad = p === "gps_off" || p === "denied" || p === "foreground_only";
    if (bad && last.current !== p) reportIssue(p === "gps_off" ? "gps_off" : "permission_denied", p);
    if (!bad && last.current && last.current !== "granted") {
      reportIssue(last.current === "gps_off" ? "gps_on" : "permission_ok");
    }
    last.current = p;
    setProblem(bad ? p : null);
    await sendHeartbeat();
  }, []);

  useEffect(() => {
    check();
    const t = setInterval(check, 30_000);
    const sub = AppState.addEventListener("change", (st) => st === "active" && check());
    return () => { clearInterval(t); sub.remove(); };
  }, [check]);

  if (!problem) return <>{children}</>;

  const gpsOff = problem === "gps_off";
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: colors.redLight, justifyContent: "center", padding: 24 }]}>
      <View style={{ alignItems: "center" }}>
        <Ionicons name="location-outline" size={64} color={colors.red} />
        <Text style={[s.h1, { textAlign: "center", marginVertical: 12 }]}>{gpsOff ? "Location is OFF" : "Location permission changed"}</Text>
        <Text style={{ textAlign: "center", fontSize: 15, lineHeight: 22, color: colors.text, marginBottom: 24 }}>
          {gpsOff
            ? "You are on duty. Turn location on to continue. While it is off your manager is alerted and this time is marked as unaccounted."
            : "Location must be set to \"Allow all the time\" while you are on duty. Your manager has been notified."}
        </Text>
      </View>
      {gpsOff
        ? <Button title="Turn on location" variant="danger" onPress={async () => { await askToTurnOnGps(); check(); }} />
        : <Button title="Open settings" variant="danger" onPress={() => Linking.openSettings()} />}
    </SafeAreaView>
  );
}
