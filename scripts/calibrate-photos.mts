import sharp from 'sharp';
import { CURATED_PHOTOS } from '../packages/app/src/utils/unsplash-catalog.ts';
const dropped = 'photo-1507525428034-b723cf961d3e photo-1484291470158-b8f8d608850d photo-1468413253725-0d5181091126 photo-1744024400385-462f45c02633 photo-1744783720264-a7c4d54b155c photo-1770110628704-86ba8c7b3b1c photo-1454496522488-7a8e488e8606 photo-1458668383970-8ddd3927deed photo-1727976971228-ee2e309c90c1 photo-1483354483454-4cd359948304 photo-1787117754799-75c2b97d66a8 photo-1506104489822-562ca25152fe photo-1558591710-4b4a1ae0f04d photo-1579546929518-9e396f3cc809 photo-1528459801416-a9e53bbf4e17 photo-1741806914386-c60073a0fed3 photo-1765498067720-6ff6847f8f85 photo-1698471058817-a280ddf07704 photo-1760294750422-07572513d0de photo-1518972734183-c5b490a7c637 photo-1641247940945-b8329abedc00 photo-1609668627336-4fee026204f7 photo-1765498069280-b863094c17bf photo-1778294411660-5dd9e24daa03 photo-1597216101660-cae6b98ae212 photo-1779226871405-843a391c70bc photo-1794083123054-8a13c2f928ef photo-1717501218385-55bc3a95be94 photo-1718011087751-e82f1792aa32 photo-1717501219604-cc1902b5d845 photo-1738082956213-aa554ba67bda photo-1772230398112-0419b5f6ca57 photo-1776719316358-f3b246e88f3d photo-1776719315528-b793722cac9d photo-1562932831-afcfe48b5786 photo-1526344966-89049886b28d photo-1639056496887-3caaa605609b photo-1708009254530-2b3c1ee00cfe photo-1651910853503-b77731a6e718 '.trim().split(' ');
const jobs = [...dropped.map((id) => ['dropped', id]), ...Object.values(CURATED_PHOTOS).flat().map((p) => ['kept', p.id])];
const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
async function one([label, id]: string[]) {
  const res = await fetch(`https://images.unsplash.com/${id}?w=640&h=400&fit=crop&auto=format&q=80`);
  if (!res.ok) { console.log('CAL', label, id, 'HTTP', res.status); return; }
  const { data } = await sharp(Buffer.from(await res.arrayBuffer())).resize(640, 400, { fit: 'cover' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const cells: number[] = Array(160).fill(0);
  for (let y = 0; y < 400; y++) for (let x = 0; x < 640; x++) {
    const i = (y * 640 + x) * 3;
    cells[Math.floor(y / 40) * 16 + Math.floor(x / 40)] += 0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]);
  }
  console.log('CAL', label, id, cells.map((c) => Math.round((c / 1600) * 100)).join(','));
}
const queue = [...jobs];
await Promise.all(Array.from({ length: 8 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await one(j); }));
