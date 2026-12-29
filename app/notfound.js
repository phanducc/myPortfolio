// Trang 404: kích hoạt easter eggs meme mèo, bảng lệnh nhanh và sao băng 2D khi người dùng lạc đường.

import { initCommandPalette } from './lib/cmdk.js';
import { initShootingStars } from './lib/fx.js';
import { initMemeEasterEggs } from './lib/memes.js';

initMemeEasterEggs({ page: '404' });
initCommandPalette();
initShootingStars();
