import io
import re
from typing import Any, Dict, List

try:
    from PIL import Image, ImageOps
    import pytesseract

    _OCR_IMPORTS_OK = True
except ImportError:  # pragma: no cover - handled gracefully when optional deps absent
    Image = None
    ImageOps = None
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


def extract_text_from_image(raw_bytes: bytes, language: LanguageCode) -> Dict[str, Any]:
    """Run real local OCR using Tesseract when available; never fabricates text."""
    if not is_ocr_available():
        return {
            "ocr_available": False,
            "extracted_text": "",
            "error": "Tesseract OCR engine is not available in this runtime.",
            "warning": None,
        }

    try:
        image = Image.open(io.BytesIO(raw_bytes))
        prepared = _preprocess_for_ocr(image)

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
                text = pytesseract.image_to_string(prepared, lang="eng")
            else:
                raise

        cleaned = "\n".join(line.strip() for line in text.splitlines() if line.strip())
        return {
            "ocr_available": True,
            "extracted_text": cleaned,
            "error": None,
            "warning": warning,
        }
    except Exception as exc:
        return {
            "ocr_available": True,
            "extracted_text": "",
            "error": f"Unable to decode image for OCR: {exc}",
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
