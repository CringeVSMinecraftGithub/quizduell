interface QuizDuellLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export function QuizDuellLogo({ size = 'md' }: QuizDuellLogoProps) {
  const dims =
    size === 'sm'
      ? 'h-9'
      : size === 'lg'
        ? 'h-24 md:h-28'
        : 'h-16 md:h-20';

  return (
    <svg
      viewBox="0 0 360 155"
      className={`${dims} w-auto select-none drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]`}
      role="img"
      aria-label="Quizduell"
    >
      <defs>
        <linearGradient id="qdBolt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff3b5c" />
          <stop offset="100%" stopColor="#d90429" />
        </linearGradient>
      </defs>
      {/* QUIZ slanted wordmark */}
      <g transform="translate(8,8) skewX(-9)">
        <text
          x="16"
          y="64"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="68"
          letterSpacing="1"
          fill="#070d1b"
          stroke="#070d1b"
          strokeWidth="16"
          strokeLinejoin="round"
        >
          QUIZ
        </text>
        <text
          x="16"
          y="64"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="68"
          letterSpacing="1"
          fill="#ffffff"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinejoin="round"
        >
          QUIZ
        </text>
      </g>
      {/* DUELL slanted wordmark */}
      <g transform="translate(122,52) skewX(-9)">
        <text
          x="10"
          y="78"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="74"
          letterSpacing="1"
          fill="#070d1b"
          stroke="#070d1b"
          strokeWidth="16"
          strokeLinejoin="round"
        >
          DUELL
        </text>
        <text
          x="10"
          y="78"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="74"
          letterSpacing="1"
          fill="#ffffff"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinejoin="round"
        >
          DUELL
        </text>
      </g>
      {/* Red Lightning Bolt between QUIZ and DUELL */}
      <path
        d="M174 8 L116 86 L154 86 L124 148 L208 62 L166 62 Z"
        fill="url(#qdBolt)"
        stroke="#070d1b"
        strokeWidth="9"
        strokeLinejoin="round"
      />
      <path
        d="M174 8 L116 86 L154 86 L124 148 L208 62 L166 62 Z"
        fill="url(#qdBolt)"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
