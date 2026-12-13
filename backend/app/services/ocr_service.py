import io
import re
import zipfile
import xml.etree.ElementTree as ET
from typing import Any, Dict, List

try:
    from pypdf import PdfReader

    _PYPDF_OK = True
except ImportError:  # pragma: no cover
    PdfReader = None
    _PYPDF_OK = False

try:
    from PIL import Image, ImageOps, ImageStat
    import pytesseract

    _OCR_IMPORTS_OK = True
except ImportError:  # pragma: no cover - handled gracefully when optional deps absent
    Image = None
    ImageOps = None
    ImageStat = None
    pytesseract = None
    _OCR_IMPORTS_OK = False

from app.schemas import LanguageCode

_TESS_LANG_MAP = {
    LanguageCode.EN: "eng",
    LanguageCode.HI: "hin+eng",
    LanguageCode.KN: "kan+eng",
}


def is_ocr_available() -> bool:
    if not _OCR_IMPORTS_OK or pytesseract is None:
        return False
    try:
        pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


def _preprocess_for_ocr(image: "Image.Image") -> "Image.Image":
    """Normalize orientation, contrast, and resolution for clearer Tesseract OCR."""
    processed = ImageOps.exif_transpose(image)
    if processed.mode not in ("RGB", "L"):
        processed = processed.convert("RGB")
    gray = processed.convert("L")
    gray = ImageOps.autocontrast(gray, cutoff=1)

    width, height = gray.size
    if 0 < width < 1000:
        scale = min(2.0, 1000.0 / width)
        new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
        resampling = getattr(Image, "Resampling", Image).LANCZOS
        gray = gray.resize(new_size, resampling)

    return gray


def get_available_ocr_languages() -> List[str]:
    """Return installed Tesseract language codes, or empty list if unavailable."""
    if not _OCR_IMPORTS_OK or pytesseract is None:
        return []
    try:
        return list(pytesseract.get_languages(config=""))
    except Exception:
        return []


def extract_document_paragraphs(raw_text: str) -> List[str]:
    """Group OCR output into ordered paragraphs while preserving headings and bullet items."""
    if not raw_text:
        return []
    blocks = re.split(r"\n\s*\n+", raw_text.strip())
    paragraphs: List[str] = []
    for block in blocks:
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        if not lines:
            continue
        # Keep bulleted/numbered items or short heading lines separated cleanly
        current: List[str] = []
        for line in lines:
            is_bullet = bool(re.match(r"^(?:[-*•]|\d+[.)])\s+", line))
            if is_bullet and current:
                paragraphs.append(" ".join(current))
                current = [line]
            else:
                current.append(line)
        if current:
            paragraphs.append(" ".join(current))
    return paragraphs


def _estimate_ocr_confidence(prepared: "Image.Image", lang_code: str) -> Dict[str, Any]:
    """Estimate Tesseract word confidence without failing if image_to_data is unavailable."""
    try:
        output_cls = getattr(pytesseract, "Output", None)
        if output_cls is None or not hasattr(pytesseract, "image_to_data"):
            return {"confidence": None, "word_count": 0}
        data = pytesseract.image_to_data(prepared, lang=lang_code, output_type=output_cls.DICT)
        confs = []
        words = data.get("text") or []
        raw_confs = data.get("conf") or []
        for word, conf in zip(words, raw_confs):
            if not str(word).strip():
                continue
            try:
                val = float(conf)
                if val >= 0:
                    confs.append(val)
            except (TypeError, ValueError):
                continue
        if not confs:
            return {"confidence": None, "word_count": 0}
        return {
            "confidence": round(sum(confs) / len(confs), 1),
            "word_count": len(confs),
        }
    except Exception:
        return {"confidence": None, "word_count": 0}


def extract_text_from_image(raw_bytes: bytes, language: LanguageCode) -> Dict[str, Any]:
    """Run real local OCR using Tesseract when available; never fabricates text."""
    if not is_ocr_available():
        return {
            "ocr_available": False,
            "extracted_text": "",
            "paragraphs": [],
            "ocr_confidence": None,
            "document_quality": "unavailable",
            "error": "Tesseract OCR engine is not available in this runtime.",
            "warning": None,
        }

    try:
        image = Image.open(io.BytesIO(raw_bytes))
        prepared = _preprocess_for_ocr(image)

        low_contrast_frame = False
        if ImageStat is not None:
            stat = ImageStat.Stat(prepared)
            if stat.stddev and stat.stddev[0] < 8.0:
                low_contrast_frame = True

        lang_code = _TESS_LANG_MAP.get(language, "eng")
        available_langs = get_available_ocr_languages()
        warning = None

        if language == LanguageCode.KN and available_langs and "kan" not in available_langs:
            lang_code = "eng"
            warning = (
                "Kannada Tesseract data (kan.traineddata) is not installed in this runtime; "
                "OCR used English only."
            )
        elif language == LanguageCode.HI and available_langs and "hin" not in available_langs:
            lang_code = "eng"
            warning = (
                "Hindi Tesseract data (hin.traineddata) is not installed in this runtime; "
                "OCR used English only."
            )

        try:
            text = pytesseract.image_to_string(prepared, lang=lang_code)
        except Exception as exc:
            if lang_code != "eng":
                warning = (
                    f"OCR for '{lang_code}' failed ({exc}); fell back to English OCR."
                )
                lang_code = "eng"
                text = pytesseract.image_to_string(prepared, lang="eng")
            else:
                raise

        paragraphs = extract_document_paragraphs(text)
        cleaned = "\n\n".join(paragraphs) if paragraphs else "\n".join(line.strip() for line in text.splitlines() if line.strip())
        conf_info = _estimate_ocr_confidence(prepared, lang_code)
        ocr_confidence = conf_info["confidence"]
        alnum_count = sum(1 for ch in cleaned if ch.isalnum())

        if alnum_count == 0:
            document_quality = "empty"
        elif low_contrast_frame or (ocr_confidence is not None and ocr_confidence < 45.0) or alnum_count < 12:
            document_quality = "low"
        else:
            document_quality = "good"

        return {
            "ocr_available": True,
            "extracted_text": cleaned,
            "paragraphs": paragraphs,
            "ocr_confidence": ocr_confidence,
            "document_quality": document_quality,
            "error": None,
            "warning": warning,
        }
    except Exception as exc:
        return {
            "ocr_available": True,
            "extracted_text": "",
            "paragraphs": [],
            "ocr_confidence": None,
            "document_quality": "empty",
            "error": f"Unable to decode image for OCR: {exc}",
            "warning": None,
        }


def extract_text_from_docx(raw_bytes: bytes) -> Dict[str, Any]:
    """Extract ordered paragraphs from a DOCX file using Python stdlib."""
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            if "word/document.xml" not in zf.namelist():
                return {
                    "ocr_available": True,
                    "extracted_text": "",
                    "paragraphs": [],
                    "ocr_confidence": None,
                    "document_quality": "empty",
                    "error": "Invalid DOCX file (missing document.xml).",
                    "warning": None,
                }
            xml_bytes = zf.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs: List[str] = []
        for p in root.findall(".//w:p", ns):
            texts = [t.text for t in p.findall(".//w:t", ns) if t.text]
            joined = "".join(texts).strip()
            if joined:
                paragraphs.append(joined)
        cleaned = "\n\n".join(paragraphs)
        return {
            "ocr_available": True,
            "extracted_text": cleaned,
            "paragraphs": paragraphs,
            "ocr_confidence": 100.0 if paragraphs else None,
            "document_quality": "good" if paragraphs else "empty",
            "error": None,
            "warning": None,
        }
    except Exception as exc:
        return {
            "ocr_available": True,
            "extracted_text": "",
            "paragraphs": [],
            "ocr_confidence": None,
            "document_quality": "empty",
            "error": f"Unable to read DOCX file: {exc}",
            "warning": None,
        }


def extract_text_from_pdf(raw_bytes: bytes) -> Dict[str, Any]:
    """Extract ordered text and paragraphs from a digital PDF."""
    if not _PYPDF_OK or PdfReader is None:
        return {
            "ocr_available": False,
            "extracted_text": "",
            "paragraphs": [],
            "ocr_confidence": None,
            "document_quality": "unavailable",
            "error": "PDF text extraction library is not available in this runtime.",
            "warning": None,
        }
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
        page_texts: List[str] = []
        for page in reader.pages:
            txt = (page.extract_text() or "").strip()
            if txt:
                page_texts.append(txt)
        raw_text = "\n\n".join(page_texts)
        paragraphs = extract_document_paragraphs(raw_text)
        cleaned = "\n\n".join(paragraphs)
        return {
            "ocr_available": True,
            "extracted_text": cleaned,
            "paragraphs": paragraphs,
            "ocr_confidence": 100.0 if paragraphs else None,
            "document_quality": "good" if paragraphs else "empty",
            "error": None,
            "warning": (
                None
                if paragraphs
                else "No selectable text was found in this PDF. If it is a scanned image PDF, capture or upload a photo/PNG of the page."
            ),
        }
    except Exception as exc:
        return {
            "ocr_available": True,
            "extracted_text": "",
            "paragraphs": [],
            "ocr_confidence": None,
            "document_quality": "empty",
            "error": f"Unable to read PDF file: {exc}",
            "warning": None,
        }


def extract_structured_fields(text: str) -> Dict[str, Any]:
    """Extract only visible dates, totals/prices, expiry lines, and bus/route numbers from OCR text."""
    if not text:
        return {}

    dates = re.findall(
        r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})\b",
        text,
        flags=re.IGNORECASE,
    )
    amounts = re.findall(
        r"(?:₹|Rs\.?|INR|\$|USD)\s*\d+(?:[.,]\d{1,2})?",
        text,
        flags=re.IGNORECASE,
    )
    total_lines: List[str] = [
        line.strip()
        for line in text.splitlines()
        if re.search(
            r"\b(?:total|grand\s+total|amount|mrp|price|balance|due|exp|expiry|best\s+before|use\s+by)\b",
            line,
            re.IGNORECASE,
        )
    ][:6]
    bus_candidates = re.findall(
        r"\b(?:[A-Z]{1,3}-?\d{1,4}[A-Z]?|\d{2,4}[A-Z]{0,2})\b",
        text,
    )

    fields: Dict[str, Any] = {}
    if dates:
        fields["dates"] = list(dict.fromkeys(dates))[:6]
    if amounts:
        fields["amounts"] = list(dict.fromkeys(amounts))[:8]
    if total_lines:
        fields["key_lines"] = total_lines
    if bus_candidates:
        fields["number_tokens"] = list(dict.fromkeys(bus_candidates))[:8]
    return fields
