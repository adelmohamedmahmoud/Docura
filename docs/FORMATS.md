# Supported formats matrix

`R` = read/preview, `W` = write/convert, `—` = not planned.

| Format | Kind token | Status today | Target phase |
| --- | --- | --- | --- |
| PDF | `pdf` | Library, metadata, thumbnails. Reader not built. | 4 |
| DOC / DOCX | `doc` / `docx` | Indexed and listed; preview not built | 5 |
| PPT / PPTX | `ppt` / `pptx` | Indexed; preview not built | 5 |
| XLS / XLSX | `xls` / `xlsx` | Indexed; preview not built | 5 |
| CSV | `csv` | Indexed; grid preview planned | 5 |
| TXT | `txt` | Indexed | 4 |
| RTF | `rtf` | Indexed | 5 |
| ODT / ODS / ODP | `odt` / `ods` / `odp` | Indexed | 6 |
| JPG / PNG / WEBP | `jpg` / `png` / `webp` | Indexed; image preview planned | 4 |
| Unknown | `unknown` | Indexed, shown as a generic file | — |

Conversion targets named in the brief (DOCX→PDF, PDF→images, images→PDF, XLSX→CSV, …) are
declared in the Tools screen and marked "not built yet" until the conversion engine exists.
No conversion is simulated.
