import { Redirect } from "expo-router";
import { isMember, useAuth } from "@/auth/AuthProvider";
import { JoinScreen } from "@/components/join/JoinScreen";

export default function Join() {
  const { me } = useAuth();
  if (isMember(me)) return <Redirect href="/tonight" />;
  return <JoinScreen />;
}
