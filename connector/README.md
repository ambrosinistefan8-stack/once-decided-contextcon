# Once Decided · optional Meko connector

The offline reviewer and browser demo continue to work without this connector. Start every command below in the project root, the directory containing `ADR-001.md` and `connector/`. Use Node.js 24 or later. Keep the original UTF-8 bytes and LF endings.

## Verify the code offline

```sh
node connector/meko.cjs
node --test connector/test.cjs
```

The first command pins the local decision. The second runs eight tests with simulated clients. Neither command needs a package install, account or network. To run under Node 26's permission model without network or write access:

```sh
node --permission --allow-fs-read=. --test --test-isolation=none connector/test.cjs
```

The expected SHA-256 of [ADR-001](../ADR-001.md), including its final newline, is

```text
3120412ae8a42b6aa57ca5756d8ef729e8ce0fd64c984fe5d4dd10d0eb7bdf05
```

## Decide whether to make a live request

The live command writes to Meko. It creates **two conversations and one memory** in a datapack you provide. Provider limits, data retention and usage charges may apply. Check your account first. Proceed only with permission and sufficient free allowance. The walkthrough below is optional.

1. Create a **new, empty, private test datapack** in your own Meko portal. Verify the name, privacy, owner and absence of data in the portal. Use its UUID. This connector validates the UUID format but cannot attest to ownership, privacy or emptiness. Do not use a work, shared or previously tested datapack.
2. Use a fresh, revocable test key with the narrowest permissions available for that pack. Keep the terminal local. Disable tracing, shell transcription and debug logs. Never put the key in command arguments, a source file, an issue or a screenshot.
3. For the live path only, install the pinned MCP SDK from the npm registry. The SDK version is 1.32.0. The offline tests do not download it. Keep the generated lockfile locally to pin transitive dependencies for your own reproduction.

```sh
npm install --prefix connector --ignore-scripts --no-audit --no-fund
```

## Run once, manually

Choose **one** of these alternatives. The flag confirms that you checked the datapack. Both examples pass exactly two lines through a pipe, the datapack UUID followed by the test key. The CLI rejects direct interactive input and unknown flags. Use the masked prompts. Do not paste credentials into the command itself.

**PowerShell 7.1 or later**

```powershell
& {
  $pack = Read-Host 'New empty private datapack UUID' -MaskInput
  $secret = Read-Host 'One-use Meko key' -MaskInput
  try {
    @($pack, $secret) | node connector/meko.cjs --write-once-to-my-new-empty-private-pack
  } finally {
    Remove-Variable -Name pack,secret -ErrorAction SilentlyContinue
  }
}
```

**Bash**

```bash
(
  set +x
  read -r -s -p 'New empty private datapack UUID: ' pack || exit 1
  printf '\n'
  read -r -s -p 'One-use Meko key: ' secret || exit 1
  printf '\n'
  printf '%s\n%s\n' "$pack" "$secret" | node connector/meko.cjs --write-once-to-my-new-empty-private-pack
)
```

Revoke the test key in Meko immediately after the attempt, including after failure. Inspect the datapack in the portal before deciding how to retain or clean up the test. The connector never deletes remote data.

## What the result establishes

1. The CLI checks the input file against the fixed digest. It reserves a directory under the current user's home folder at `.once-decided/<sha256-of-lowercase-pack-uuid>/` before any connection. An existing folder stops the attempt. This local guard works across copies run under the same home directory. It cannot prevent another computer or user from reusing a pack.
2. The writer connects through the Model Context Protocol to `https://mcp.mekodata.ai/mcp`. The custom fetch function disallows redirects and other destinations. The writer checks the tool schemas, creates a conversation and uses its returned ID for a single `memory_add`. The only project text it sends is the pinned ADR. The shared scope includes the test datapack and a fresh agent identifier.
3. After closing the writer, a separate SDK client creates a new conversation under its own agent identifier. It passes that conversation ID to `memory_search` with a fixed query. An empty result can trigger two further searches. No retry repeats the write.
4. Only an exact UTF-8 digest match succeeds. A matching text is saved as `retrieved-ADR-001.md` in the reservation directory. The CLI prints the returned digest. It does not print raw server replies, keys or account identifiers. Do not publish the reservation directory.
5. If the process stops, let the reservation stand. A timeout may occur after a successful remote write. Review the portal first. Never rerun against that pack. Use a new empty test pack only if a fresh attempt is explicitly intended.

A match proves a byte-for-byte round trip across two SDK clients in the same account. It cannot prove that Claude Code read a memory or that memory caused a score change. The live experiment documented by the project used a separate private client. This portable implementation was checked offline against simulated responses. The live connector does not launch a model, execute fetched text, edit the saved exports or update the review scores.
