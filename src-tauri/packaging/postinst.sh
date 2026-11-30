#!/bin/sh
# Lets the bundled core create a TUN device without running the whole app as root.
setcap cap_net_admin,cap_net_bind_service,cap_net_raw+ep /usr/bin/fern-core || true
exit 0
