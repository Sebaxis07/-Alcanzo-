import readline from 'node:readline';
import yauzl from 'yauzl';

/**
 * Parsea una línea CSV respetando comillas dobles y comillas escapadas ("").
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export interface CsvRowHandler {
  (row: Record<string, string>, lineNumber: number): void;
}

/**
 * Lee en streaming una tabla .txt dentro de un archivo GTFS .zip.
 * Invoca `onRow` por cada fila de datos (sin cargar todo el archivo en RAM).
 */
export function streamGtfsTable(
  zipPath: string,
  tableName: string,
  onRow: CsvRowHandler
): Promise<{ found: boolean; rowCount: number }> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (openErr, zipfile) => {
      if (openErr || !zipfile) {
        reject(openErr ?? new Error(`No se pudo abrir ${zipPath}`));
        return;
      }

      let found = false;
      let rowCount = 0;
      let settled = false;

      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        try {
          zipfile.close();
        } catch {
          // ignore
        }
        reject(err);
      };

      zipfile.on('error', fail);

      zipfile.on('entry', (entry) => {
        const baseName = entry.fileName.split('/').pop();
        if (baseName !== tableName) {
          zipfile.readEntry();
          return;
        }

        found = true;
        zipfile.openReadStream(entry, (streamErr, readStream) => {
          if (streamErr || !readStream) {
            fail(streamErr ?? new Error(`No se pudo leer ${tableName}`));
            return;
          }

          const rl = readline.createInterface({
            input: readStream,
            crlfDelay: Infinity,
          });

          let headers: string[] | null = null;
          let lineNumber = 0;

          rl.on('line', (rawLine) => {
            if (settled) return;
            lineNumber++;
            const line =
              lineNumber === 1 ? rawLine.replace(/^\uFEFF/, '') : rawLine;
            if (!line.trim()) return;

            const cols = parseCsvLine(line);
            if (!headers) {
              headers = cols.map((h) => h.trim());
              return;
            }

            const row: Record<string, string> = {};
            for (let i = 0; i < headers.length; i++) {
              row[headers[i]] = cols[i] ?? '';
            }

            try {
              rowCount++;
              onRow(row, lineNumber);
            } catch (err) {
              rl.close();
              readStream.destroy();
              fail(err);
            }
          });

          rl.on('error', fail);
          rl.on('close', () => {
            if (settled) return;
            settled = true;
            try {
              zipfile.close();
            } catch {
              // ignore
            }
            resolve({ found, rowCount });
          });
        });
      });

      zipfile.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({ found, rowCount });
      });

      zipfile.readEntry();
    });
  });
}

export async function readGtfsTableAll(
  zipPath: string,
  tableName: string
): Promise<{ found: boolean; rows: Record<string, string>[] }> {
  const rows: Record<string, string>[] = [];
  const { found } = await streamGtfsTable(zipPath, tableName, (row) => {
    rows.push(row);
  });
  return { found, rows };
}
