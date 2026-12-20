import Image from "next/image";

type PhoneMockupFanProps = {
  prioritizeHero?: boolean;
  className?: string;
};

export default function PhoneMockupFan({
  prioritizeHero = false,
  className = "",
}: PhoneMockupFanProps) {
  return (
    <div
      className={`relative mx-auto h-[420px] w-full max-w-sm md:h-[560px] md:max-w-none lg:h-[590px] ${className}`.trim()}
    >
      <div className="absolute left-1/2 top-0 z-10 -translate-x-[calc(25%-25px)] rotate-[12deg] md:-translate-x-[calc(110%+25px)] md:-rotate-[14deg]">
        <Image
          src="/images/app-screenshots/maps-iphone.png"
          alt="VineMe map view"
          width={1125}
          height={2279}
          sizes="(min-width: 1024px) 228px, (min-width: 768px) 209px, 210px"
          className="h-auto w-[210px] drop-shadow-[0_18px_24px_rgba(44,34,53,0.22)] md:w-[209px] lg:w-[228px]"
          priority={prioritizeHero}
        />
      </div>
      <div className="hidden md:block absolute left-1/2 top-0 z-10 translate-x-[calc(10%+25px)] rotate-[14deg]">
        <Image
          src="/images/app-screenshots/home-page-iphone.png"
          alt="VineMe home page showing user's groups"
          width={1125}
          height={2279}
          sizes="(min-width: 1024px) 228px, 209px"
          className="h-auto w-[209px] drop-shadow-[0_18px_24px_rgba(44,34,53,0.22)] lg:w-[228px]"
        />
      </div>
      <div className="absolute left-1/2 top-4 z-20 -translate-x-[calc(60%+25px)] -rotate-[8deg] md:top-0 md:-translate-x-1/2 md:rotate-0">
        <Image
          src="/images/app-screenshots/manage-groups-iphone.png"
          alt="VineMe manage groups view"
          width={1125}
          height={2279}
          sizes="(min-width: 1024px) 251px, (min-width: 768px) 228px, 230px"
          className="h-auto w-[230px] drop-shadow-[0_24px_30px_rgba(44,34,53,0.34)] md:w-[228px] lg:w-[251px]"
          priority={prioritizeHero}
        />
      </div>
    </div>
  );
}
