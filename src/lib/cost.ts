import type { City } from "./cities";
import type { Leg } from "./types";

// Fiyatlar elle güncellenir; değiştirince PRICED tarihini de değiştir. Kaynaklar README'de.
export const PRICED = "2 Ocak 2027";
export const LITRES = 7; // 100 km'de benzin
const FUEL: Record<City, number> = { istanbul: 77.5, ankara: 78.6, izmir: 78.9 }; // TL/litre

/** Yakıt (TL, tek yön); otopark, köprü ve tünel ücreti dahil değildir. */
export const driveCost = (city: City, metres: number) => Math.max(5, Math.round(((metres / 1000) * (LITRES / 100) * FUEL[city]) / 5) * 5);

const ASIA = new Set("Adalar Ataşehir Beykoz Çekmeköy Kadıköy Kartal Maltepe Pendik Sancaktepe Sultanbeyli Şile Tuzla Ümraniye Üsküdar".split(" "));
/** Araçla Boğaz'ı geçer mi: köprü ya da tünel ücreti ayrıca ödenir. */
export const crosses = (city: City, from: string, to: string) => city === "istanbul" && ASIA.has(from) !== ASIA.has(to);

type Steps = [upTo: number, price: number][];
const step = (steps: Steps, units: number) => (steps.find(([upTo]) => units <= upTo) ?? steps.at(-1)!)[1];

/** İstanbulkart tam, 20 Temmuz 2026 tarifesi. */
const ISTANBUL = {
  first: 46.2,
  change: [34.4, 26.42, 17.18],
  metrobus: [[1, 33.08], [2, 39.57], [3, 46.2], [9, 52.81], [15, 58], [21, 60.69], [27, 62.67], [33, 64.03], [43, 68.59]] as Steps, // durak
  marmaray: [[7, 37.4], [14, 47.74], [21, 55.11], [28, 63.56], [35, 74.24], [43, 82.17]] as Steps, // istasyon
  ferry: [[3, 58.52], [8, 65.21], [Infinity, 76.9]] as Steps, // km; Şehir Hatları'nın hat fiyatlarına göre yaklaşık
  ferryChange: [41.43, 34.28, 29.92],
  islands: 151.23,
};
function istanbul(legs: Leg[]) {
  const nth = (prices: number[], n: number) => prices[Math.min(n, prices.length) - 1];
  let total = 0, rides = 0;
  for (const { line, units } of legs) {
    if (line.includes("ring otobüsü")) continue; // ücretsiz
    // Metrobüse aktarmada indirim yok; Marmaray da kendi tarifesinden sayılır.
    if (line === "Metrobüs") total += step(ISTANBUL.metrobus, units);
    else if (line === "Marmaray") total += step(ISTANBUL.marmaray, units);
    else if (line === "Vapur") total += !units ? ISTANBUL.islands : rides ? nth(ISTANBUL.ferryChange, rides) : step(ISTANBUL.ferry, units);
    else total += rides ? nth(ISTANBUL.change, rides) : ISTANBUL.first;
    rides++;
  }
  return total;
}

/**
 * İzmirim Kart tam, 1 Nisan 2026 tarifesi. Merkez hatlarında ve İZBAN'da 90 dakika aktarma bedava; İZBAN'a aktarmada
 * yalnızca 20 km sonrası ödenir. 19.00-20.00 arasındaki yarım tarife sayılmaz.
 */
const IZMIR = { first: 35, izban: { upTo: 20, price: 40, more: 1.5 }, byKm: { upTo: 10, price: 33, more: 1.1 }, far: 77.5, airport: 77 };
const lines = (text: string) => new Set(text.split(" "));
const FAR = lines("760 761 795 798 835 837 883 906 936 978");
const AIRPORT = lines("200 202 204 206");
/** Merkez dışı hatlar: aktarma hakkı vermez, aktarma indirimi de almaz. */
const OUTER = lines(
  "179 609 611 616 618 621 640 641 642 643 644 645 651 652 653 656 657 664 665 666 668 678 679 692 693 694 701 707 709 710 712 713 714 715 719 721 722 724 729 732 733 734 737 738 743 744 745 747 752 753 754 755 758 759 762 763 766 767 768 769 770 772 774 775 776 778 780 781 782 783 784 785 786 787 788 789 790 791 792 793 794 799 813 829 831 832 833 834 836 839 842 849 865 872 881 961 962 967 976 979 989 990 991",
);
function izmir(legs: Leg[]) {
  const along = ({ upTo, price, more }: typeof IZMIR.izban, km: number) => price + Math.max(0, km - upTo) * more;
  let total = 0, paid = false;
  for (const { line, units } of legs) {
    if (line === "İZBAN") {
      total += along(IZMIR.izban, units) - (paid ? IZMIR.izban.price : 0);
      paid = true;
    } else if (units && line !== "Vapur") total += along(IZMIR.byKm, units);
    else if (FAR.has(line)) total += IZMIR.far;
    else if (AIRPORT.has(line)) total += IZMIR.airport;
    else if (OUTER.has(line)) total += IZMIR.first;
    else if (!paid) {
      total += IZMIR.first;
      paid = true;
    }
  }
  return total;
}

/** Tam bilet ücreti (TL, tek yön). Yürüyerek 0. */
export const rideCost = (city: City, legs: Leg[]) => Math.round(city === "izmir" ? izmir(legs) : istanbul(legs));
