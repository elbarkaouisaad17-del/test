#include <stdio.h>

int main(){
    char Name[100];
    char DOB[100];
    char Mobile[100];
    fgets(Name,30,stdin);
    fgets(DOB,100,stdin);
    fgets(Mobile,100,stdin);
    printf("Name : %s\n",Name);
    printf("DOB :%s\n", DOB);
    printf("Mobile :%s", Mobile);
    return 0;
}