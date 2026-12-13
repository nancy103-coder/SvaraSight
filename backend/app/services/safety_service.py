import re
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Tuple

from app.config import Settings
from app.schemas import AssistantMode, LanguageCode, SafetyAnalyzeResponse
from app.services.ai_provider import generate_ai_text

_URGENCY_PATTERNS = [
    r"\b(urgent|immediately|right now|act fast|within \d+ (?:minutes?|hours?)|account (?:blocked|suspended|frozen)|last warning|disconnect(?:ed)? today)\b",
]
_SENSITIVE_REQUEST_PATTERNS = [
    r"\b(otp|pin|cvv|password|passcode|kyc|aadhaar|pan card|bank account|debit card|credit card|upi pin|verify your account)\b",
]
_PAYMENT_TRAP_PATTERNS = [
    r"\b(lottery|prize|won|reward|refund|cashback|click to claim|collect request|pay now to receive|scan qr to receive|enter upi pin to receive)\b",
]
_REMOTE_APP_PATTERNS = [
    r"\b(anydesk|teamviewer|quicksupport|rustdesk|screen\s*share|download\s+apk|install\s+(?:this\s+)?app|\.apk)\b",
]
_URL_PATTERN = re.compile(r"https?://[^\s]+|www\.[^\s]+", re.IGNORECASE)
_SHORTENER_DOMAINS = ("bit.ly", "tinyurl.com", "t.co", "rb.gy", "cutt.ly", "shorturl.at", "is.gd")
_IMPERSONATION_PATTERN = re.compile(
    r"\b(bank|sbi|hdfc|icici|axis|rbi|income tax|police|customs|courier|fedex|amazon|paypal|uidai|epfo|electricity|government)\b",
    re.IGNORECASE,
)

_COPY: Dict[LanguageCode, Dict[str, object]] = {
    LanguageCode.EN: {
        "urgency": "Urgency or pressure language detected (e.g., immediate action or account suspension threat).",
        "sensitive": "Requests or mentions sensitive credentials (OTP, PIN, KYC, password, or card details).",
        "payment": "Mentions unexpected prizes, refunds, or UPI collect/QR payment traps.",
        "remote_app": "Asks to install an app, APK, or screen-sharing tool (common remote-access scam tactic).",
        "links": lambda n, sample: f"Contains {n} link(s): {sample}. Links are NOT verified as safe.",
        "shortener": "Uses a shortened URL that hides the true destination domain.",
        "raw_ip": "Link points directly to a raw IP address instead of an official domain.",
        "impersonation": "May be impersonating a bank, agency, or well-known company. This check cannot confirm the sender.",
        "none": "No common keyword triggers matched; treat unknown senders with caution.",
        "recommendations": [
            "Never share OTPs, UPI PINs, passwords, or CVV numbers with anyone.",
            "Do not install screen-sharing apps or APK files requested by unknown callers or messages.",
            "Do not tap unverified links; open your official bank or service app directly.",
        ],
        "disclaimer": (
            "This automated check highlights common scam patterns only. It is NOT a definitive security verification "
            "and cannot guarantee that any link or message is safe."
        ),
        "summary_flags": lambda n, joined, disc: f"Scam Shield found {n} warning indicator(s): {joined} {disc}",
        "summary_clean": lambda disc: (
            "No common keyword scam indicators were matched in this text, but that does NOT mean the message or any link is safe. "
            + disc
        ),
    },
    LanguageCode.HI: {
        "urgency": "जल्दबाज़ी या धमकी वाली भाषा मिली (जैसे खाता बंद होने की चेतावनी)।",
        "sensitive": "संवेदनशील जानकारी (OTP, UPI PIN, KYC, पासवर्ड या कार्ड विवरण) माँगी जा रही है।",
        "payment": "अप्रत्याशित इनाम, रिफंड या पैसे पाने के लिए UPI/QR जाल का संकेत मिला।",
        "remote_app": "कोई ऐप, APK या स्क्रीन-शेयरिंग टूल इंस्टॉल करने को कहा गया है (आम धोखाधड़ी तरीका)।",
        "links": lambda n, sample: f"इसमें {n} लिंक है: {sample}। लिंक सुरक्षित हैं या नहीं, इसकी पुष्टि नहीं की गई है।",
        "shortener": "छोटे किए गए (shortened) URL का उपयोग हुआ है जो असली वेबसाइट छुपाता है।",
        "raw_ip": "लिंक आधिकारिक डोमेन के बजाय सीधे IP पते पर जाता है।",
        "impersonation": "यह किसी बैंक या सरकारी संस्था का रूप धारण कर सकता है; भेजने वाले की पुष्टि नहीं हो सकती।",
        "none": "कोई सामान्य स्कैम कीवर्ड नहीं मिला, फिर भी अनजान संदेशों से सावधान रहें।",
        "recommendations": [
            "किसी के साथ भी OTP, UPI PIN, पासवर्ड या CVV साझा न करें।",
            "अनजान कहने पर स्क्रीन-शेयरिंग ऐप या APK फ़ाइल इंस्टॉल न करें।",
            "संदिग्ध लिंक पर क्लिक करने के बजाय आधिकारिक बैंक ऐप खोलें।",
        ],
        "disclaimer": (
            "यह स्वचालित जांच केवल सामान्य स्कैम संकेतों को दिखाती है। यह पूर्ण सुरक्षा सत्यापन नहीं है "
            "और किसी लिंक के सुरक्षित होने की गारंटी नहीं देती।"
        ),
        "summary_flags": lambda n, joined, disc: f"स्कैम शील्ड को {n} चेतावनी संकेत मिले: {joined} {disc}",
        "summary_clean": lambda disc: (
            "इस संदेश में सामान्य स्कैम कीवर्ड नहीं मिले, लेकिन इसका मतलब यह नहीं है कि संदेश या लिंक सुरक्षित है। "
            + disc
        ),
    },
    LanguageCode.KN: {
        "urgency": "ತುರ್ತು ಅಥವಾ ಬೆದರಿಕೆಯ ಭಾಷೆ ಕಂಡುಬಂದಿದೆ (ಉದಾ: ಖಾತೆ ಸ್ಥಗಿತಗೊಳ್ಳುವ ಎಚ್ಚರಿಕೆ).",
        "sensitive": "ಸೂಕ್ಷ್ಮ ಮಾಹಿತಿ (OTP, UPI PIN, KYC, ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ ಕಾರ್ಡ್ ವಿವರ) ಕೇಳುತ್ತಿದೆ.",
        "payment": "ಅನಿರೀಕ್ಷಿತ ಬಹುಮಾನ, ಮರುಪಾವತಿ ಅಥವಾ UPI/QR ಹಣ ಪಡೆಯುವ ಬಲೆಯ ಸೂಚನೆ ಕಂಡುಬಂದಿದೆ.",
        "remote_app": "ಅಪರಿಚಿತ ಆ್ಯಪ್, APK ಅಥವಾ ಸ್ಕ್ರೀನ್-ಶೇರ್ ಟೂಲ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಲು ಹೇಳುತ್ತಿದೆ.",
        "links": lambda n, sample: f"ಇದರಲ್ಲಿ {n} ಲಿಂಕ್(ಗಳು) ಇವೆ: {sample}. ಲಿಂಕ್ ಸುರಕ್ಷಿತವಾಗಿದೆ ಎಂದು ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ.",
        "shortener": "ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಮರೆಮಾಡುವ ಚಿಕ್ಕ (shortened) URL ಬಳಸಲಾಗಿದೆ.",
        "raw_ip": "ಲಿಂಕ್ ಅಧಿಕೃತ ಡೊಮೇನ್ ಬದಲಿಗೆ ನೇರವಾಗಿ IP ವಿಳಾಸಕ್ಕೆ ಹೋಗುತ್ತದೆ.",
        "impersonation": "ಬ್ಯಾಂಕ್ ಅಥವಾ ಸರ್ಕಾರಿ ಸಂಸ್ಥೆಯಂತೆ ನಟಿಸುತ್ತಿರಬಹುದು; ಕಳುಹಿಸಿದವರನ್ನು ದೃಢೀಕರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.",
        "none": "ಸಾಮಾನ್ಯ ಸ್ಕ್ಯಾಮ್ ಪದಗಳು ಕಂಡುಬಂದಿಲ್ಲ, ಆದರೂ ಅಪರಿಚಿತ ಸಂದೇಶಗಳ ಬಗ್ಗೆ ಎಚ್ಚರದಿಂದಿರಿ.",
        "recommendations": [
            "ಯಾರೊಂದಿಗೂ OTP, UPI PIN, ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ CVV ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.",
            "ಅಪರಿಚಿತರ ಸೂಚನೆಯಂತೆ ಸ್ಕ್ರೀನ್-ಶೇರ್ ಆ್ಯಪ್ ಅಥವಾ APK ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಬೇಡಿ.",
            "ಸಂಶಯಾಸ್ಪದ ಲಿಂಕ್ ಒತ್ತುವ ಬದಲು ಅಧಿಕೃತ ಬ್ಯಾಂಕ್ ಆ್ಯಪ್ ತೆರೆಯಿರಿ.",
        ],
        "disclaimer": (
            "ಈ ಸ್ವಯಂಚಾಲಿತ ಪರಿಶೀಲನೆ ಸಾಮಾನ್ಯ ಸ್ಕ್ಯಾಮ್ ಲಕ್ಷಣಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ. ಇದು ಅಂತಿಮ ಭದ್ರತಾ ದೃಢೀಕರಣವಲ್ಲ."
        ),
        "summary_flags": lambda n, joined, disc: f"ಸ್ಕ್ಯಾಮ್ ಶೀಲ್ಡ್ {n} ಎಚ್ಚರಿಕೆ ಸೂಚನೆಗಳನ್ನು ಕಂಡುಹಿಡಿದಿದೆ: {joined} {disc}",
        "summary_clean": lambda disc: (
            "ಸಾಮಾನ್ಯ ಸ್ಕ್ಯಾಮ್ ಪದಗಳು ಕಂಡುಬಂದಿಲ್ಲ, ಆದರೆ ಸಂದೇಶ ಅಥವಾ ಲಿಂಕ್ ಸುರಕ್ಷಿತವಾಗಿದೆ ಎಂದು ಇದರ ಅರ್ಥವಲ್ಲ. "
            + disc
        ),
    },
}


def _detect_indicators(message: str, language: LanguageCode) -> Tuple[str, List[str], List[str]]:
    t = _COPY.get(language, _COPY[LanguageCode.EN])
    indicators: List[str] = []
    lower = message.lower()

    urgency_hit = any(re.search(pat, lower) for pat in _URGENCY_PATTERNS)
    sensitive_hit = any(re.search(pat, lower) for pat in _SENSITIVE_REQUEST_PATTERNS)
    payment_hit = any(re.search(pat, lower) for pat in _PAYMENT_TRAP_PATTERNS)
    remote_hit = any(re.search(pat, lower) for pat in _REMOTE_APP_PATTERNS)

    if urgency_hit:
        indicators.append(str(t["urgency"]))
    if sensitive_hit:
        indicators.append(str(t["sensitive"]))
    if payment_hit:
        indicators.append(str(t["payment"]))
    if remote_hit:
        indicators.append(str(t["remote_app"]))

    urls = _URL_PATTERN.findall(message)
    if urls:
        indicators.append(t["links"](len(urls), ", ".join(urls[:3])))  # type: ignore[operator]
        if any(short in u.lower() for u in urls for short in _SHORTENER_DOMAINS):
            indicators.append(str(t["shortener"]))
        if any(re.search(r"https?://\d+\.\d+\.\d+\.\d+", u) for u in urls):
            indicators.append(str(t["raw_ip"]))

    if _IMPERSONATION_PATTERN.search(message) and (urgency_hit or sensitive_hit or remote_hit or urls):
        indicators.append(str(t["impersonation"]))

    if len(indicators) >= 2:
        risk_level = "HIGH RISK"
    elif len(indicators) == 1:
        risk_level = "SUSPICIOUS"
    else:
        risk_level = "NO OBVIOUS INDICATORS"

    return risk_level, indicators, list(t["recommendations"])  # type: ignore[arg-type]


async def analyze_message_safety(
    message: str,
    language: LanguageCode,
    settings: Settings,
) -> SafetyAnalyzeResponse:
    t = _COPY.get(language, _COPY[LanguageCode.EN])
    risk_level, indicators, recommendations = _detect_indicators(message, language)
    disclaimer = str(t["disclaimer"])

    ai_text = await generate_ai_text(
        prompt=(
            f"Analyze this message for scam or phishing indicators without claiming any link is verified safe:\n\n{message}"
        ),
        mode=AssistantMode.DIGITAL_SAFETY,
        language=language,
        settings=settings,
    )

    if ai_text:
        spoken_summary = f"{ai_text} {disclaimer}"
        source = "ai"
        ai_available = True
    else:
        if indicators:
            spoken_summary = t["summary_flags"](len(indicators), " ".join(indicators), disclaimer)  # type: ignore[operator]
        else:
            spoken_summary = t["summary_clean"](disclaimer)  # type: ignore[operator]
        source = "local-rule"
        ai_available = False

    return SafetyAnalyzeResponse(
        request_id=str(uuid.uuid4()),
        language=language,
        risk_level=risk_level,
        spoken_summary=spoken_summary,
        indicators=indicators or [str(t["none"])],
        recommendations=recommendations,
        disclaimer=disclaimer,
        response_source=source,
        ai_available=ai_available,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
