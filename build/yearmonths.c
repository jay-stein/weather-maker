/* Monthly totals from a GHCN-Daily by-year csv on stdin. Lines out: station month element (0 max, 1 min, 2 rain, 3 average) days sum. The file is in date order, so stations are kept in a hash table. */
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#define H (1<<18)
static char id[H][12];static short n[H][12][4];static float s[H][12][4];
int main(){char l[256];while(fgets(l,sizeof l,stdin)){char*f[8];int k=0;char*p=l;f[k++]=p;for(;*p&&k<8;p++)if(*p==','){*p=0;f[k++]=p+1;}if(k<7||f[5][0])continue;
 int e=!strcmp(f[2],"TMAX")?0:!strcmp(f[2],"TMIN")?1:!strcmp(f[2],"PRCP")?2:!strcmp(f[2],"TAVG")?3:-1;if(e<0)continue;unsigned h=5381;for(p=f[0];*p;p++)h=h*33^*p;h&=H-1;while(id[h][0]&&strcmp(id[h],f[0]))h=(h+1)&(H-1);strncpy(id[h],f[0],11);
 int m=(atoi(f[1])/100)%100-1;if(m<0||m>11)continue;n[h][m][e]++;s[h][m][e]+=atof(f[3])/10;}
 for(int h=0;h<H;h++)if(id[h][0])for(int m=0;m<12;m++)for(int e=0;e<4;e++)if(n[h][m][e]>19)printf("%s %d %d %d %.1f\n",id[h],m,e,n[h][m][e],s[h][m][e]);}
