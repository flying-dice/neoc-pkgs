# Design previews

These fifteen PNGs are unmodified copies of the approved neocloud migration designs published in
`flying-dice/neocloud-apps`, pinned to commit `bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2`, directory
`design/2026-12-03-migration-review/`. The directory's own README matches each picture to its app by exact
filename. They are design previews (the product owner approved the iPhone and iPad pairs on 3 December 2026), not
screenshots of the shipped apps. The site loads one only on that app's own page.

| Local file | Pinned source file | App | SHA-256 |
| --- | --- | --- | --- |
| `todos.png` | `01-todos.png` | Todos | `482b339b26616fd52a60f0f7d866c97372c13fbb70c5a61808d86f8218978c42` |
| `notes.png` | `02-notes.png` | Notes | `1e59ed2350d6b2560b486266a40e36ce34c6ff95c0993ac98e02d2368f2c9aab` |
| `calculator.png` | `03-calculator.png` | Calculator | `b95da9058fd138e10c537ee75dc4ee582e8f9c30c74af5ede5ba94c70811419e` |
| `notebooks.png` | `04-notebooks.png` | Notebooks | `b00e474e6b2acdd7e63836dca59bf7dccf39b3933ed5038b4ef8aa5262f7862e` |
| `projects.png` | `05-projects.png` | Projects | `7afef109d944c806fc26a1f803af63dd54cd25d562aef80cf40fcf664543a057` |
| `pages.png` | `06-pages.png` | Pages | `7ebb04080e6df019964d06a2d986f60063c4b89dac559f1b7928864417a0f601` |
| `skills.png` | `07-skills.png` | Skills | `9a2ce9b41712febda7a44abf344f8fe58dcb646dcbec408446f589b4202e34cb` |
| `agents.png` | `08-agents.png` | Agents | `51979a657bb23cba1c45bdb1b98c602c407e344baa66c6d33b726c59393c49d3` |
| `containers.png` | `09-containers.png` | Containers | `fe165983fcf655c3b2910fa7c6b89c23bda773ce590efcb1ed8b7e76bb4d577b` |
| `processes.png` | `10-processes.png` | Processes | `35139095d94d948445e597c00b13a1d94cbcc369045a57520b2219978aacad01` |
| `terminal.png` | `11-terminal.png` | Terminal | `1a933b1aecea43b804de083a00b57ac0dd7b83c36b2b8eae33b9c107aabfc676` |
| `dns.png` | `12-dns.png` | DNS | `48aba229170541c9b48bf2ba0b2b0eb0fc43f8f422214f4b1537664342242b0d` |
| `services.png` | `13-services.png` | Services | `4a4db85930783325f5d5997534e391f2dc4427ad9e433c64c33434c1865ffb45` |
| `keychain.png` | `14-keychain.png` | Keychain | `4af48829c00e7c88ec48ef99f523e39b6e11ea1c01b5ba7dec4effca79ff5777` |
| `telemetry.png` | `15-telemetry.png` | Telemetry | `5b4dfc7b6fa6c859cf7f687397819d38fde4789ac1590f287425cf2bbd9da256` |

Apps Desktop (`neocloud-apps`) has no design preview in that directory and none is shown for it.
`tests/apps.test.ts` checks every file here against this table's hashes (through `src/lib/data/apps.ts`).
