import { Fragment, ReactNode } from 'react';

const UNBROKEN_PHRASE_REGEX =
  /(\bAl[-\u2010-\u2015\s]+Ikhlas\b|\bAl[-\u2010-\u2015][A-Za-z]+\b)/gi;

/**
 * Keeps compound proper names such as "Al-Ikhlas" or "Al Ikhlas" intact on one line
 * so browsers never split them across lines at the hyphen or space.
 */
export function renderUnbrokenText(text: string): ReactNode {
  if (!text) return text;
  const parts = text.split(UNBROKEN_PHRASE_REGEX);
  if (parts.length === 1) return text;

  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return (
        <span key={index} className="inline-block whitespace-nowrap">
          {part}
        </span>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}
