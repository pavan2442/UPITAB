import { Stack } from "expo-router";

export default function Layout() {
  return (
    <Stack>
      <Stack.Screen
        name="index"
        options={{
          title: "UPI Tab",
          headerStyle: { backgroundColor: "#0f0f0f" },
          headerTintColor: "#ffffff",
          headerTitleStyle: { fontWeight: "bold", fontSize: 20 },
        }}
      />
    </Stack>
  );
}
