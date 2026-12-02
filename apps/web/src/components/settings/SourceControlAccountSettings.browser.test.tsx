import { EnvironmentId } from "@t3tools/contracts";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { Atom } from "effect/reactivity";
import * as Option from "effect/Option";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { AppAtomRegistryProvider } from "../../rpc/atomRegistry";
import { SourceControlAccountSettings } from "./SourceControlAccountSettings";
import { DiscoveryItemRow } from "./SourceControlSettings";

const definition = sourceControlClients.find("github")!;

const state = vi.hoisted(() => ({ open: vi.fn(), write: vi.fn(), close: vi.fn() }));
vi.mock("../../hooks/useSettings", async (original) => ({
  ...(await original<typeof import("../../hooks/useSettings")>()),
  useEnvironmentSettings: () => ({ hosts: {} }),
}));
vi.mock("../../hooks/useLocalStorage", async (original) => ({
  ...(await original<typeof import("../../hooks/useLocalStorage")>()),
  useLocalStorage: () => [false],
}));
vi.mock("../../state/session", async (original) => ({
  ...(await original<typeof import("../../state/session")>()),
  useEnvironmentScope: () => true,
  readEnvironmentScope: () => true,
}));
vi.mock("../../state/server", async (original) => ({
  ...(await original<typeof import("../../state/server")>()),
  serverEnvironment: {
    configValueAtom: () => Atom.make({ cwd: "C:/test", keybindings: [] }),
    updateSettings: "save",
  },
}));
vi.mock("../../state/terminal", async (original) => ({
  ...(await original<typeof import("../../state/terminal")>()),
  terminalEnvironment: { open: "open", write: "write", close: "close" },
}));
vi.mock("../../state/terminalSessions", async (original) => ({
  ...(await original<typeof import("../../state/terminalSessions")>()),
  useThreadRunningTerminalIds: () => [],
}));
vi.mock("../../state/use-atom-command", () => ({
  useAtomCommand: (command: keyof typeof state) => state[command],
}));
vi.mock("../ThreadTerminalDrawer", () => ({
  TerminalViewport: () => <div>Sign-in terminal</div>,
}));

it("opens a second GitHub login without removing the existing account", async () => {
  for (const command of Object.values(state))
    command.mockReset().mockResolvedValue({ _tag: "Success", value: {} });
  await using screen = await render(
    <SourceControlAccountSettings
      environmentId={EnvironmentId.make("test")}
      definition={definition}
      credentials={definition.credentials!}
      auth={{
        status: "authenticated",
        host: Option.some("github.com"),
        account: Option.some("personal"),
        detail: Option.none(),
        accounts: [{ host: "github.com", account: "personal", active: true, authenticated: true }],
      }}
      onSaved={() => {}}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Add GitHub account" }));
  await vi.waitFor(() =>
    expect(state.write).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ data: "gh auth login --hostname github.com --web" }),
      }),
    ),
  );
  await expect.element(screen.getByText("Signed in as")).toBeVisible();
  await expect.element(screen.getByText("Sign-in terminal")).toBeVisible();
});

it("announces the account only while its name is revealed", async () => {
  const definition = sourceControlClients.find("github");
  if (!definition?.credentials) throw new Error("GitHub credentials are required for this test");
  const account = "demo-user";
  const label = "Toggle source control account visibility";
  await using screen = await render(
    <AppAtomRegistryProvider>
      <SourceControlAccountSettings
        environmentId={EnvironmentId.make("account-visibility-test")}
        definition={definition}
        credentials={definition.credentials}
        auth={{
          status: "authenticated",
          account: Option.some(account),
          host: Option.some("github.com"),
          detail: Option.none(),
          accounts: [{ host: "github.com", account, active: true, authenticated: true }],
        }}
        onSaved={vi.fn()}
      />
    </AppAtomRegistryProvider>,
  );
  const toggle = screen.getByRole("button", { name: label, exact: true });
  await expect.element(toggle).toHaveAccessibleName(label);
  await userEvent.click(toggle);

  const revealed = screen.getByRole("button", { pressed: true }).last();
  await expect.element(revealed).toHaveAccessibleName(`${label}: ${account}`);
  await userEvent.click(revealed);

  await expect.element(toggle).toHaveAccessibleName(label);
  await expect.element(toggle).not.toHaveTextContent(account);
});

it("names the Git availability switch in the UI language", async () => {
  await using screen = await render(
    <DiscoveryItemRow
      item={{
        kind: "git",
        implemented: true,
        label: "Git",
        status: "available",
        version: Option.some("2.47.0"),
        installHint: "Install Git",
        detail: Option.none(),
      }}
    />,
    { locale: "de" },
  );
  await expect.element(screen.getByRole("switch")).toHaveAccessibleName("Verfügbarkeit von Git");
});
