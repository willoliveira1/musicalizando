import { ActionIcon, AppShell, Box, Group, NavLink, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core";
import {
  IconFileMusic,
  IconGuitarPick,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconMusic,
  IconPlugConnectedX,
  IconSettings,
} from "@tabler/icons-react";
import type { MouseEvent } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useHealth } from "../api/health";
import { RepertoireDrawer } from "../features/workspace/RepertoireDrawer";
import { SiteFrames } from "../features/workspace/SiteFrames";
import { TabBar } from "../features/workspace/TabBar";
import { useWorkspace } from "../features/workspace/WorkspaceProvider";

const navItems = [
  { label: "Repertório", path: "/", icon: IconMusic },
  { label: "Acordes", path: "/acordes", icon: IconGuitarPick },
  { label: "Tablaturas", path: "/tabs", icon: IconFileMusic },
  { label: "Configurações", path: "/configuracoes", icon: IconSettings },
];

export function AppLayout() {
  const { sidebarCollapsed, tabs } = useWorkspace();
  const hasTabs = tabs.length > 0;

  return (
    <AppShell
      layout="alt"
      header={{ height: 40, collapsed: !hasTabs }}
      navbar={{ width: sidebarCollapsed ? 56 : 220, breakpoint: 0 }}
      padding={0}
    >
      {hasTabs && (
        <AppShell.Header>
          <TabBar />
        </AppShell.Header>
      )}

      <AppShell.Navbar p={sidebarCollapsed ? 0 : "md"}>
        {sidebarCollapsed ? <CollapsedNav /> : <ExpandedNav />}
      </AppShell.Navbar>

      <AppShell.Main h="100dvh" style={{ display: "flex", flexDirection: "column" }}>
        <Box style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Outlet />
          <SiteFrames />
          <RepertoireDrawer />
        </Box>
      </AppShell.Main>
    </AppShell>
  );
}

// Com abas abertas, "Repertório" abre e fecha a gaveta em vez de navegar; ele
// fica destacado com a gaveta aberta ou no Repertório em tela cheia.
function useNavItem() {
  const location = useLocation();
  const { tabs, drawerOpen, toggleDrawer } = useWorkspace();

  return (path: string) => {
    if (path !== "/") {
      return { active: location.pathname === path, onClick: undefined };
    }
    const onClick =
      tabs.length > 0
        ? (e: MouseEvent) => {
            e.preventDefault();
            toggleDrawer();
          }
        : undefined;
    return { active: drawerOpen || location.pathname === "/", onClick };
  };
}

function ExpandedNav() {
  const navItem = useNavItem();
  const health = useHealth();
  const { toggleSidebar } = useWorkspace();

  return (
    <>
      <Group justify="space-between" wrap="nowrap" gap="xs" mb="md">
        <Text fw={700} size="lg">
          Agrega Músicas
        </Text>
        <ActionIcon variant="subtle" color="gray" aria-label="Minimizar menu" onClick={toggleSidebar}>
          <IconLayoutSidebarLeftCollapse size={18} />
        </ActionIcon>
      </Group>

      <Stack gap={4} style={{ flex: 1 }}>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            component={Link}
            to={item.path}
            label={item.label}
            leftSection={<item.icon size={18} />}
            active={navItem(item.path).active}
            onClick={navItem(item.path).onClick}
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
    </>
  );
}

function CollapsedNav() {
  const navItem = useNavItem();
  const health = useHealth();
  const { toggleSidebar } = useWorkspace();

  return (
    <Stack align="center" gap={6} py={14} style={{ flex: 1 }}>
      <ActionIcon variant="light" size={36} aria-label="Expandir menu" onClick={toggleSidebar} mb={10}>
        <IconLayoutSidebarLeftExpand size={20} />
      </ActionIcon>

      {navItems.map((item) => {
        const { active, onClick } = navItem(item.path);
        return (
          <Tooltip key={item.path} label={item.label} position="right">
            <ActionIcon
              component={Link}
              to={item.path}
              size={36}
              variant={active ? "light" : "subtle"}
              color={active ? undefined : "gray"}
              aria-label={item.label}
              data-active={active || undefined}
              onClick={onClick}
            >
              <item.icon size={20} />
            </ActionIcon>
          </Tooltip>
        );
      })}

      {health.isError && (
        <Tooltip label="API offline" position="right">
          <ThemeIcon variant="transparent" color="red" size={36} role="img" aria-label="API offline" mt="auto">
            <IconPlugConnectedX size={20} />
          </ThemeIcon>
        </Tooltip>
      )}
    </Stack>
  );
}
