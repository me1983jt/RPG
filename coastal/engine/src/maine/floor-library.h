#pragma once
#include "floor-library-data.h"
#include <algorithm>
#include <array>
#include <cstring>
#include <string_view>
namespace maine::floor_library {
// Pixel centers mapped back onto the floor square's two isometric axes.
constexpr std::array<unsigned char, 80 * 36> makeGroundCoverage()
{
    std::array<unsigned char, 80 * 36> coverage{};
    for (int y = 0; y < 36; ++y) {
        for (int x = 0; x < 80; ++x) {
            const int dx = 2 * (x - 48) + 1;
            const int dy = 2 * y + 1;
            const int u = 32 * dy - 24 * dx;
            const int v = 48 * dy + 12 * dx;
            coverage[y * 80 + x] = u >= 0 && u < 3072 && v >= 0 && v < 3072;
        }
    }
    return coverage;
}
inline constexpr auto groundCoverage = makeGroundCoverage();
inline bool roadMaterial(std::string_view name,int id){return id==18||name.find("road")!=name.npos||name.find("asph")!=name.npos;}
inline int family(std::string_view name,int id,bool indoor,bool coastal) {
 auto has=[&](std::string_view s){return name.find(s)!=std::string_view::npos;};
 if(id<=1 || has("stripe")||has("marking")||has("crosswalk")||has("water")||has("lava")||has("grid")||has("exit")) return -1;
 if(has("wood")||has("plank")||has("board"))return 7;
 if(has("metal")||has("steel")||has("grate"))return 9;
 if(has("sidewalk")||has("curb"))return 5;
 if(roadMaterial(name,id))return 4;
 if(has("concr")||has("cement"))return indoor?9:5;
 if(has("brick")||has("paver")||has("cobble"))return indoor?8:5;
 if(has("carpet")||has("linol")||has("ceram"))return 8;
 // Generic exterior placeholders under roofs should not become snow.
 if(indoor&&(id==2289||id==2290||has("grass")))return 8;
 if(has("sand")||has("beach"))return indoor?8:(coastal?6:2);
 if(has("grass")||id==2289||id==2290)return 0;
 if(has("snow")||has("ice"))return indoor?8:1;
 if(has("forest")||has("pine")||has("needle"))return indoor?8:3;
 if(has("dirt")||has("gravel")||has("soil")||has("mud")||has("brn")||has("edg"))return indoor?8:2;
 if(has("floor")||has("tile"))return 8;
 return indoor?8:2;
}
// Smooth deterministic terrain field in map coordinates, not screen coordinates.
inline unsigned terrainHash(unsigned x,unsigned y,unsigned seed){unsigned h=x*374761393u+y*668265263u+seed*2246822519u;h=(h^(h>>13))*1274126177u;return (h^(h>>16))&255u;}
inline int snowField(unsigned x,unsigned y,unsigned seed){
 constexpr unsigned span=7; unsigned a=x/span,b=y/span,u=x%span,v=y%span;
 return (terrainHash(a,b,seed)*(span-u)*(span-v)+terrainHash(a+1,b,seed)*u*(span-v)+terrainHash(a,b+1,seed)*(span-u)*v+terrainHash(a+1,b+1,seed)*u*v)/(span*span);
}
inline int terrainFamily(int f,int id,bool indoor,bool roadEdge,unsigned x,unsigned y,unsigned seed){
 if(indoor||f<0)return f;
 if(f!=0)return f;
 if(roadEdge)return 2;
 int snow=snowField(x,y,seed);
 return snow>170?1:(snow<75?2:0);
}
inline int variant(int f,unsigned square,int id){if(f<0||f>=11)return -1; // Keep manufactured surfaces consistent across repeated uses of the same native tile.
 unsigned location=(f==4||f==5||f==7||f==8||f==9)?0u:square;
 unsigned h=location*2654435761u+unsigned(id)*2246822519u;h^=h>>16;return ranges[f][0]+h%ranges[f][1];}
// Regional snow bias; names are normalized by the caller.
inline bool coastalMap(std::string_view map){
 return map.find("beach")!=map.npos||map.substr(0,3)=="oob"||map.substr(0,3)=="og1"||map.substr(0,2)=="y2"||map.substr(0,2)=="y4";
}
inline int regionalBias(std::string_view map){
 if(map.find("gvl")!=map.npos||map.find("gvw")!=map.npos||map.find("gvc")!=map.npos||map.find("fk")!=map.npos)return 28;
 if(map.find("harm")!=map.npos||map.find("farm")!=map.npos)return 12;
 if(coastalMap(map))return -18;
 return 0;
}
struct Blend {int first,second,weight;};
inline Blend terrainBlend(int f,int id,bool indoor,bool roadEdge,unsigned x,unsigned y,unsigned seed,int bias,unsigned square){
 int a=variant(f,square,id);
 if(indoor)return {a,-1,0};
 if(f==4||f==5){
  // Vary snow and wear over several neighboring squares. Keep the same
  // material and tile silhouette so road stripes and special tiles stay native.
  const int count=ranges[f][1];
  const int offset=a-ranges[f][0];
  const int alternate=ranges[f][0]+(offset+count/2)%count;
  const int weight=snowField(x,y,seed^0x6d2b79f5u);
  return {a,alternate,weight};
 }
 if(roadEdge && f==2){
  const int snow=snowField(x,y,seed)+bias;
  if(snow>150){
   return {a,variant(1,square,id),std::min(190,(snow-150)*3)};
  }
  const int weight=24+snowField(x,y,seed^0xb5297a4du)/5;
  return {a,variant(4,0,18),weight};
 }
 if(roadEdge||f!=0)return {a,-1,0};
 int n=snowField(x,y,seed)+bias;
 if(n<55)return {variant(2,square,id),-1,0};
 if(n<95)return {variant(2,square,id),variant(0,square,id),(n-55)*256/40};
 if(n<150)return {variant(0,square,id),-1,0};
 if(n<190)return {variant(0,square,id),variant(1,square,id),(n-150)*256/40};
 return {variant(1,square,id),-1,0};
}
inline Blend winterPavement(Blend base, int id, unsigned x, unsigned y, unsigned seed)
{
 const int slush = snowField(x, y, seed ^ 0x958ae731u);
 if (slush > 166) return {base.first, variant(1, y * 100 + x, id), std::min(100, (slush - 166) * 2)};
 // A second asphalt texture changes the crack and wheel-wear pattern.
 const int wear = snowField(x + 3, y, seed ^ 0x251b362bu);
 if (wear < 95) base.second = ranges[4][0] + (base.second - ranges[4][0] + 1) % ranges[4][1];
 return base;
}
inline bool southernCoastDistrict(std::string_view map)
{
 if (const auto extension = map.find('.'); extension != map.npos) map = map.substr(0, extension);
 constexpr std::array<std::string_view, 18> districts{
  "y1vill", "y2beach", "y3rtext", "y4cape", "y5out",
  "k1yard", "k2town", "k3rtext", "p1port", "p2cong", "p3west", "p4east",
  "bid1", "bid2", "wells1", "og1", "oob1", "oob2",
 };
 return std::find(districts.begin(), districts.end(), map) != districts.end();
}
inline Blend coastalPavement(Blend base, std::string_view name, int material, int id,
    unsigned x, unsigned y, unsigned seed)
{
 const int weather = snowField(x, y, seed ^ 0x62f319edu);
 if (name.substr(0, 2) == "k1" && material == 4 && weather < 135) {
  return {base.first, variant(2, y * 100 + x, id), (135 - weather) / 2};
 }
 if (name.substr(0, 2) == "p1" && material == 5 && weather > 115) {
  return {base.first, variant(7, y * 100 + x, id), std::min(185, (weather - 115) * 2)};
 }
 if (coastalMap(name) && name[0] != 'y' && material == 7 && weather > 120) {
  return {base.first, variant(1, y * 100 + x, id), std::min(150, (weather - 120) * 2)};
 }
 if (material == 4 && southernCoastDistrict(name)) return winterPavement(base, id, x, y, seed);
 return base;
}
inline int mixColor(int a,int b,int w){int c=0;for(int shift=0;shift<=10;shift+=5)c|=((((a>>shift)&31)*(256-w)+((b>>shift)&31)*w+128)/256)<<shift;return c;}
// York's snow field is sampled in projected world pixels, so it crosses tile
// boundaries and stays put when the camera moves.
inline int yorkDrift(int x, int y, int span, unsigned seed)
{
 const int u = x % span, v = y % span;
 const int a = x / span, b = y / span;
 const int top = terrainHash(a,b,seed)*(span-u) + terrainHash(a+1,b,seed)*u;
 const int bottom = terrainHash(a,b+1,seed)*(span-u) + terrainHash(a+1,b+1,seed)*u;
 return (top*(span-v)+bottom*v)/(span*span);
}
inline int yorkSurface(int material, int texture, int x, int y, unsigned seed)
{
 // Projected coordinates are shifted to stay positive over the whole map.
 const int drift = (yorkDrift(x,y,73,seed)*5 + yorkDrift(x,y,21,seed^0x511u)*2
     + yorkDrift(x,y,7,seed^0x543u))/8;
 const int grit = static_cast<int>(terrainHash(x,y,seed^0x771u)%3)-1;
 const bool hardSurface = material == 4 || material == 5 || material == 7;
 const int snow = hardSurface ? std::clamp((drift-148)*3,0,145)
                              : std::clamp((drift-85)*6,0,256);
 const std::array<int,3> soil = material == 4 ? std::array<int,3>{10,10,10}
     : material == 5 ? std::array<int,3>{14,14,13}
     : material == 7 ? std::array<int,3>{15,12,9}
     : std::array<int,3>{14,14,11};
 const std::array<int,3> frost{24,25,26};
 int result=0;
 for(int channel=0;channel<3;++channel){
  const int shift=10-5*channel;
  const int detail=hardSurface ? (((texture>>shift)&31)-15)/(material==7?2:4) : 0;
  const int bed=soil[channel]+detail+grit;
  const int value=(bed*(256-snow)+(frost[channel]+grit/2)*snow+128)/256;
  result|=std::clamp(value,0,31)<<shift;
 }
 return result;
}
inline int textureMaterial(int texture)
{
 for (int family=0; family<11; ++family) {
  if(texture>=ranges[family][0] && texture<ranges[family][0]+ranges[family][1])return family;
 }
 return -1;
}
class FloorPalette {
public:
    FloorPalette(const unsigned char* palette, const unsigned char* mapped, const unsigned char* table)
        : palette_(palette)
        , mapped_(mapped)
        , table_(table)
        , valid_(palette && mapped && table && std::any_of(mapped + 1, mapped + 229,
              [](unsigned char value) { return value != 0; }))
    {
    }

    bool valid() const { return valid_; }

    unsigned char index(int color)
    {
        const int direct = table_[color];
        if (direct > 0 && direct < 229 && mapped_[direct]) {
            return static_cast<unsigned char>(direct);
        }

        auto& cached = fallback_[color];
        if (cached != 0) {
            return cached;
        }

        int best = 100000;
        for (int candidate = 1; candidate < 229; ++candidate) {
            if (!mapped_[candidate]) {
                continue;
            }
            const int r = (color >> 10) - (palette_[3 * candidate] >> 1);
            const int g = ((color >> 5) & 31) - (palette_[3 * candidate + 1] >> 1);
            const int b = (color & 31) - (palette_[3 * candidate + 2] >> 1);
            const int distance = r * r + g * g + b * b;
            if (distance < best) {
                best = distance;
                cached = static_cast<unsigned char>(candidate);
            }
        }
        return cached;
    }

private:
    const unsigned char* palette_;
    const unsigned char* mapped_;
    const unsigned char* table_;
    bool valid_;
    std::array<unsigned char, 32768> fallback_{};
};

inline bool render(int index, const unsigned char* native, unsigned char* out, int w, int h,
    FloorPalette& palette, int second = -1, int weight = 0, const uint16_t* colors = nullptr)
{
    if (index < 0 || index >= 600 || !native || !out || !palette.valid() || w != 80 || h != 36) {
        return false;
    }

    // Retain specialized animated surfaces and their original coverage mask.
    for (int i = 0; i < 2880; ++i) {
        if (native[i] >= 229) {
            return false;
        }
    }

    const bool blend = !colors && second >= 0 && second < 600 && weight > 0 && weight <= 256;
    for (int i = 0; i < 2880; ++i) {
        if (!native[i]) {
            out[i] = 0;
            continue;
        }
        int color = colors ? colors[i] : rgb[index][i];
        if (blend) {
            color = mixColor(color, rgb[second][i], weight);
        }
        out[i] = palette.index(color);
    }
    return true;
}

inline bool render(int index, const unsigned char* native, unsigned char* out, int w, int h,
    const unsigned char* pal, const unsigned char* mapped, const unsigned char* table,
    int second = -1, int weight = 0, const uint16_t* colors = nullptr)
{
    FloorPalette palette(pal, mapped, table);
    return render(index, native, out, w, h, palette, second, weight, colors);
}
}
