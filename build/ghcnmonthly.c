/* Monthly totals from a GHCN-Daily by-station csv on stdin. Lines out: year*12+month, element (0 max,1 min,2 rain), days, sum, wet days (>=1 mm), days taken from hourly summaries (source S). */
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#define N 3600
static int c[3][N],w[3][N],sf[3][N];static double s[3][N];
int main(){char l[512];while(fgets(l,sizeof l,stdin)){char*f[8];int n=0;char*p=l;f[n++]=p;for(;*p&&n<8;p++)if(*p==','){*p=0;f[n++]=p+1;}if(n<7)continue;
  int e=!strcmp(f[2],"TMAX")?0:!strcmp(f[2],"TMIN")?1:!strcmp(f[2],"PRCP")?2:-1;if(e<0||f[5][0])continue;long d=atol(f[1]);int k=(d/10000-1750)*12+(d/100)%100-1;if(k<0||k>=N)continue;double v=atof(f[3])/10;
  c[e][k]++;s[e][k]+=v;if(e==2&&v>=1)w[e][k]++;if(f[6][0]=='S')sf[e][k]++;}
 for(int e=0;e<3;e++)for(int k=0;k<N;k++)if(c[e][k])printf("%d %d %d %.1f %d %d\n",k+1750*12,e,c[e][k],s[e][k],w[e][k],sf[e][k]);return 0;}
