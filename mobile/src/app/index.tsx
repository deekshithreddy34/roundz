import { Redirect } from "expo-router";
import { isMember, useAuth } from "@/auth/AuthProvider";

/** Approved members go to Tonight; everyone else to the join steps (which also show review status). */
export default function Index() {
  const { me, loading } = useAuth();
  if (loading) return null;
  return <Redirect href={isMember(me) ? "/tonight" : "/join"} />;
}
