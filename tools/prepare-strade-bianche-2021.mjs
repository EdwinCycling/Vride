import {readFile,writeFile} from 'node:fs/promises';
import {cropStrade2021} from '../assets/strade-bianche-2021.mjs';

const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Gebruik node tools/prepare-strade-bianche-2021.mjs input.json nieuw-uitvoer.json');
const cropped=cropStrade2021(JSON.parse(await readFile(input,'utf8')));
await writeFile(output,JSON.stringify(cropped),{flag:'wx',encoding:'utf8'});
console.log(`HOLD · ${Math.round(cropped.lengthM)} m · ${cropped.points.length} punten`);
