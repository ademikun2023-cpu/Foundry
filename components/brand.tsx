import Image from "next/image";

export function Wordmark() {
  return (
    <Image
      className="foundry-wordmark"
      src="/images/foundry.svg"
      alt="Foundry"
      width={239}
      height={50}
      loading="eager"
      unoptimized
    />
  );
}

export default function Brand() {
  return (
    <a href="/" className="brand" aria-label="Foundry home">
      <Wordmark />
    </a>
  );
}
