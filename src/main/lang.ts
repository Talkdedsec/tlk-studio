/** İlk yüklenen parça: veri klasörünü ve dili belirler. Öbür parçalar yazılarını yüklenirken seçtiği için sırası değişmemeli. */
import { app } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { BESIDE } from './portable'
import { getSettings } from './settings'
// Programın eski adı Atölye'ydi. O adla başlayanın verisi taşınmaz (çalışma kopyalarının yolu bozulurdu), eski klasörden sürer.
const oldData = join(app.getPath('appData'), 'Atölye')
if (process.env.ATOLYE_DATA) app.setPath('userData', process.env.ATOLYE_DATA)
else if (BESIDE) app.setPath('userData', join(BESIDE, 'Data'))
else if (existsSync(join(oldData, 'settings.json')) && !existsSync(join(app.getPath('userData'), 'settings.json'))) app.setPath('userData', oldData)
/** Seçilmediyse Windows'un dili Türkçeyse Türkçe, değilse İngilizce. */
export const LANG: 'tr' | 'en' = getSettings().lang ?? ((app.getPreferredSystemLanguages()[0] ?? Intl.DateTimeFormat().resolvedOptions().locale).toLowerCase().startsWith('tr') ? 'tr' : 'en')
;(globalThis as { dil?: string }).dil = LANG
