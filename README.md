# hermes-mc-panes

Installable units for the Mission Control desktop panes of the Innoveaux Labs Hermes platform.

Each top-level directory is a **desktop half only** (`desktop/` + a name-only `plugin.yaml` + an
agent-payload marker). The agent half runs on the Hermes host and is deliberately **not** published
here. The Hermes Desktop app renders a desktop plugin only from its OWN disk, so a Desktop that
reaches the host over SSH never receives a half published on the server. The vendor rail for that
case is **Capabilities -> Plugins -> Install from Git**, which clones this repository on the machine
running the app and copies the package's `desktop/` half into that app's `desktop-plugins/`.

## Install (in the Hermes Desktop app, one line per pane)

Capabilities -> Plugins -> Install from Git, identifier:

    thebigboowah/hermes-mc-panes/mc-crm-v2
    thebigboowah/hermes-mc-panes/mc-documents
    thebigboowah/hermes-mc-panes/mc-lab
    thebigboowah/hermes-mc-panes/mc-research
    thebigboowah/hermes-mc-panes/mc-signals
    thebigboowah/hermes-mc-panes/mc-systems
    thebigboowah/hermes-mc-panes/mc-overview
    thebigboowah/hermes-mc-panes/mc-systems-pilot
    thebigboowah/hermes-mc-panes/inno-mc

Then turn each Mission Control pane On. The install lands only the desktop half here and pairs it to
the host's agent row.

## Update

Re-run Install from Git for the pane with "Force reinstall". The repository is regenerated from the
host by `platform-foundation/mc-panes-publish.py`; do not edit by hand.
