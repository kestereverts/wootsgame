# Driver sources

The seated driver is an original character with a generic adult head. No photograph, scan or biometric data of Manuel was used.

The head and neck come from the MakeHuman project's [base mesh](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) with the [adult male target](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails/caucasian-male-young.target) applied. Both data files explicitly identify their release under [CC0 1.0](CC0.md). See the [MakeHuman asset statement](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md). Only geometry and shape data were used.

The checked-in `head.mesh` is the derived subset needed to rebuild the character. It contains positions and zero-based faces. The [extractor](../scripts/extract_head.py) verifies both upstream SHA-256 digests, applies the offsets and retains only the head and neck. To reproduce it from the two pinned source files in a local directory, run `python3 assets/scripts/extract_head.py /path/to/data` from `game/`. Normal asset builds are offline.

The [driver model](../scripts/driver.py) transforms this geometry to metres and authors the skin variation, hair, beard, glasses, seated body, shirt, jeans, boots, watch and hands. Keep the driver's hands on the rim and the eyes near the cab camera. Check the face and the pose from the front and both sides when editing it.
