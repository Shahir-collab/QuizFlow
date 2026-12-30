from __future__ import annotations

import io
from pathlib import Path
from typing import Tuple

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".csv"}


def extract_text_from_bytes(filename: str, content: bytes) -> Tuple[str, str]:
    """
    Extract readable text from PDF, DOCX, TXT, MD, or CSV bytes.
    Returns (extracted_text, file_type).
    Raises ValueError on unsupported or empty/corrupted files.
    """
    ext = Path(filename or "").suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file format '{ext or 'unknown'}'. Supported formats: PDF, DOCX, TXT, MD, CSV."
        )

    if not content:
        raise ValueError("Uploaded file is empty.")

    if ext in {".txt", ".md", ".csv"}:
        for encoding in ("utf-8", "utf-16", "latin-1"):
            try:
                text = content.decode(encoding).strip()
                if text:
                    return text, ext.lstrip(".")
            except UnicodeDecodeError:
                continue
        raise ValueError("Could not decode text file encoding.")

    if ext == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content))
            pages = []
            for page in reader.pages:
                t = page.extract_text() or ""
                if t.strip():
                    pages.append(t.strip())
            text = "\n\n".join(pages).strip()
            if not text:
                raise ValueError("No selectable text found in PDF (scanned image PDFs require OCR).")
            return text, "pdf"
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"Failed to parse PDF document: {exc}") from exc

    if ext == ".docx":
        try:
            from docx import Document

            doc = Document(io.BytesIO(content))
            parts = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_txt = " | ".join(c.text.strip() for c in row.cells if c.text.strip())
                    if row_txt:
                        parts.append(row_txt)
            text = "\n".join(parts).strip()
            if not text:
                raise ValueError("No text content found inside DOCX document.")
            return text, "docx"
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"Failed to parse DOCX document: {exc}") from exc

    raise ValueError("Unsupported file format.")
