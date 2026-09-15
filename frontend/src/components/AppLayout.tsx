import { AppShell, NavLink, Stack, Text } from "@mantine/core";
import {
  IconFileMusic,
  IconGuitarPick,
  IconMusic,
  IconSettings,
} from "@tabler/icons-react";
import { Link, Outlet, useLocation } from "react-router";
import { useHealth } from "../api/health";

const navItems = [
  { label: "Repertório", path: "/", icon: IconMusic },
  { label: "Acordes", path: "/acordes", icon: IconGuitarPick },
  { label: "Tablaturas", path: "/tabs", icon: IconFileMusic },
  { label: "Configurações", path: "/configuracoes", icon: IconSettings },
];

export function AppLayout() {
  const location = useLocation();
  const health = useHealth();

  return (
    <AppShell navbar={{ width: 220, breakpoint: 0 }} padding="md">
      <AppShell.Navbar p="md">
        <Text fw={700} size="lg" mb="md">
          Agrega Músicas
        </Text>

        <Stack gap={4} style={{ flex: 1 }}>
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              component={Link}
              to={item.path}
              label={item.label}
              leftSection={<item.icon size={18} />}
              active={location.pathname === item.path}
            />
          ))}
        </Stack>

        {health.isError ? (
          <Text size="xs" c="red">
            API offline
          </Text>
        ) : (
          health.data && (
            <Text size="xs" c="dimmed">
              v{health.data.version} · API ok
            </Text>
          )
        )}
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
